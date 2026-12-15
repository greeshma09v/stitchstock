from contextlib import asynccontextmanager
import logging

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth import auth_router, users_router
from app.api.category import router as category_router
from app.api.deps import get_current_user
from app.api.inventory import router as inventory_router
from app.api.product import router as product_router
from app.api.supplier import router as supplier_router
from app.api.unit import router as unit_router
from app.core.config import settings
from app.db.database import SessionLocal
from app.mcp.auth import MCPApiKeyMiddleware
from app.mcp.server import create_mcp_http_app, mcp
from app.services import user_service
from app.services.exceptions import ServiceError

logger = logging.getLogger(__name__)


mcp_http_app = create_mcp_http_app(streamable_http_path="/mcp")


def _bootstrap_owner() -> None:
    db = SessionLocal()
    try:
        user_service.ensure_initial_owner(db)
    except Exception:
        logger.exception("Could not create the initial owner account")
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    _bootstrap_owner()
    async with mcp.session_manager.run():
        yield


app = FastAPI(
    title="StitchStock API",
    description="Inventory Management System for a Textile Shop",
    version="1.1.0",
    lifespan=lifespan,
)

cors_origins = settings.cors_origins_list
allow_all_origins = "*" in cors_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all_origins else cors_origins,
    allow_credentials=not allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Mcp-Session-Id"],
)


@app.exception_handler(ServiceError)
def handle_service_error(request: Request, exc: ServiceError):
    headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers=headers,
    )


# Public auth routes
app.include_router(auth_router)

# Everything else requires a signed-in user; owner-only routes add require_owner.
SIGNED_IN = [Depends(get_current_user)]
app.include_router(users_router)
app.include_router(category_router, dependencies=SIGNED_IN)
app.include_router(unit_router, dependencies=SIGNED_IN)
app.include_router(supplier_router, dependencies=SIGNED_IN)
app.include_router(product_router, dependencies=SIGNED_IN)
app.include_router(inventory_router, dependencies=SIGNED_IN)


@app.get("/")
def root():
    return {
        "message": "Welcome to StitchStock API!",
        "status": "running",
        "mcp_endpoint": "/mcp",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "StitchStock"
    }


# Mount Streamable HTTP MCP server at /mcp, guarded by the MCP API key.
app.mount("/", MCPApiKeyMiddleware(mcp_http_app, settings.MCP_API_KEY))

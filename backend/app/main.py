from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.category import router as category_router
from app.api.inventory import router as inventory_router
from app.api.product import router as product_router
from app.api.supplier import router as supplier_router
from app.api.unit import router as unit_router
from app.core.config import settings
from app.mcp.server import create_mcp_http_app, mcp
from app.services.exceptions import ServiceError

mcp_http_app = create_mcp_http_app(streamable_http_path="/mcp")


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with mcp.session_manager.run():
        yield


app = FastAPI(
    title="StitchStock API",
    description="Inventory Management System for a Textile Shop",
    version="1.0.0",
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
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
    )


# Register API routers
app.include_router(category_router)
app.include_router(unit_router)
app.include_router(supplier_router)
app.include_router(product_router)
app.include_router(inventory_router)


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


# Mount Streamable HTTP MCP server at /mcp
app.mount("/", mcp_http_app)

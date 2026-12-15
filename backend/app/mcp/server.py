"""StitchStock MCP Server built with the official Model Context Protocol SDK."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
from decimal import Decimal, InvalidOperation
import logging
from typing import Any, Callable, Iterator, Literal

from pydantic import ValidationError as PydanticValidationError
from sqlalchemy.orm import Session

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings

from app.core.config import settings
from app.db.database import SessionLocal
from app.models.category import Category
from app.models.stock_transaction import StockTransactionType
from app.models.unit import Unit
from app.schemas.inventory import (
    InventoryDetailResponse,
    InventoryThresholdUpdate,
    StockAdjustRequest,
    StockInRequest,
    StockOutRequest,
    StockTransactionResponse,
)
from app.schemas.product import ProductCreate, ProductResponse, ProductUpdate
from app.schemas.supplier import SupplierCreate, SupplierResponse, SupplierUpdate
from app.services import inventory_service, product_service, supplier_service
from app.services.exceptions import ServiceError

logger = logging.getLogger(__name__)

# Session factory hook (allows isolated test databases during testing).
_session_factory: Callable[[], Session] = SessionLocal


def set_session_factory(factory: Callable[[], Session]) -> None:
    """Override the SQLAlchemy session factory (primarily for tests)."""
    global _session_factory
    _session_factory = factory


@contextmanager
def _db_session() -> Iterator[Session]:
    """Provide a transactional DB session that rolls back on error and always closes."""
    db = _session_factory()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _to_decimal(value: float | int | str, field_name: str) -> Decimal:
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ToolError(f"Invalid numeric value for '{field_name}'.") from exc


def _format_pydantic_error(exc: PydanticValidationError) -> str:
    parts = []
    for err in exc.errors():
        loc = ".".join(str(p) for p in err.get("loc", ()))
        msg = err.get("msg", "Invalid value")
        parts.append(f"{loc}: {msg}" if loc else msg)
    return "; ".join(parts) or "Invalid input parameters."


def _run_tool(fn: Callable[[Session], Any]) -> Any:
    """Execute a service-backed tool inside a managed DB session with safe error mapping."""
    try:
        with _db_session() as db:
            return fn(db)
    except ToolError:
        raise
    except ServiceError as exc:
        raise ToolError(exc.detail) from exc
    except PydanticValidationError as exc:
        raise ToolError(_format_pydantic_error(exc)) from exc
    except ValueError as exc:
        raise ToolError(str(exc)) from exc
    except Exception:
        logger.exception("Unhandled error during MCP tool execution")
        raise ToolError("An unexpected internal error occurred while processing the request.")


def _variant_identifier(
    sku: str | None,
    color: str | None,
    width: str | None,
    size: str | None,
    variant_id: int,
) -> str:
    if sku:
        return sku
    attrs = [part for part in (color, width, size) if part]
    return " / ".join(attrs) if attrs else f"variant-{variant_id}"


def _serialize_product(product: Any) -> dict[str, Any]:
    validated = ProductResponse.model_validate(product)
    return {
        "id": validated.id,
        "name": validated.name,
        "sku": validated.sku,
        "description": validated.description,
        "is_active": validated.is_active,
        "category": (
            {"id": validated.category.id, "name": validated.category.name}
            if validated.category
            else {"id": validated.category_id, "name": None}
        ),
        "unit": (
            {
                "id": validated.base_unit.id,
                "name": validated.base_unit.name,
                "abbreviation": validated.base_unit.abbreviation,
            }
            if validated.base_unit
            else {"id": validated.base_unit_id, "name": None, "abbreviation": None}
        ),
        "supplier": (
            {"id": validated.supplier.id, "name": validated.supplier.name}
            if validated.supplier
            else None
        ),
        "variants": [
            {
                "id": v.id,
                "sku": v.sku,
                "color": v.color,
                "width": v.width,
                "size": v.size,
                "is_active": v.is_active,
                "quantity_on_hand": (
                    float(v.inventory.quantity_on_hand) if v.inventory else 0.0
                ),
                "min_stock_level": (
                    float(v.inventory.min_stock_level) if v.inventory else 0.0
                ),
                "is_low_stock": v.inventory.is_low_stock if v.inventory else True,
                "packaging_options": [
                    {
                        "id": pkg.id,
                        "package_name": pkg.package_name,
                        "quantity_in_base_unit": float(pkg.quantity_in_base_unit),
                        "is_default": pkg.is_default,
                    }
                    for pkg in v.packaging_options
                ],
            }
            for v in validated.variants
        ],
    }


def _serialize_inventory_item(item: InventoryDetailResponse) -> dict[str, Any]:
    return {
        "product_id": item.product_id,
        "product_name": item.product_name,
        "variant_id": item.variant_id,
        "sku_or_identifier": _variant_identifier(
            item.variant_sku or item.product_sku,
            item.color,
            item.width,
            item.size,
            item.variant_id,
        ),
        "variant_sku": item.variant_sku,
        "product_sku": item.product_sku,
        "color": item.color,
        "width": item.width,
        "size": item.size,
        "quantity_on_hand": float(item.quantity_on_hand),
        "min_stock_level": float(item.min_stock_level),
        "shortage_amount": float(item.shortage_amount),
        "is_low_stock": item.is_low_stock,
        "unit": item.unit_abbreviation or item.unit_name,
        "unit_name": item.unit_name,
        "category": item.category_name,
        "supplier_id": item.supplier_id,
        "supplier_name": item.supplier_name,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }


def _serialize_transaction(tx: StockTransactionResponse) -> dict[str, Any]:
    return {
        "id": tx.id,
        "product_id": tx.product_id,
        "product": tx.product_name,
        "variant_id": tx.variant_id,
        "variant": _variant_identifier(
            tx.variant_sku, tx.color, tx.width, tx.size, tx.variant_id
        ),
        "transaction_type": tx.transaction_type.value,
        "quantity": float(tx.quantity_delta),
        "balance_after": float(tx.balance_after),
        "unit": tx.unit_abbreviation,
        "supplier_name": tx.supplier_name,
        "notes": tx.notes,
        "recorded_by": tx.created_by_name or "MCP / system",
        "timestamp": tx.created_at.isoformat(),
    }


mcp = MCPServer(
    name="StitchStock",
    title="StitchStock Inventory & Supplier MCP Server",
    description=(
        "Manage textile and stitching-material products, variants, suppliers, "
        "stock movements, low-stock alerts, and transaction history."
    ),
    version="1.0.0",
)


@mcp.tool()
def list_products(
    search: str | None = None,
    category_id: int | None = None,
    supplier_id: int | None = None,
    active_only: bool = True,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """List products with their category, base unit, primary supplier, and variants."""
    if limit < 1 or limit > 500:
        raise ToolError("limit must be between 1 and 500.")

    def _op(db: Session):
        products = product_service.list_products(
            db,
            search=search,
            category_id=category_id,
            supplier_id=supplier_id,
            active_only=active_only,
            limit=limit,
        )
        return [_serialize_product(p) for p in products]

    return _run_tool(_op)


@mcp.tool()
def create_product(
    name: str,
    category_id: int,
    base_unit_id: int,
    sku: str | None = None,
    supplier_id: int | None = None,
    description: str | None = None,
    initial_stock: float = 0.0,
    min_stock_level: float = 0.0,
) -> dict[str, Any]:
    """Create a new product with a default trackable variant and initial inventory."""
    qty = _to_decimal(initial_stock, "initial_stock")
    min_level = _to_decimal(min_stock_level, "min_stock_level")

    def _op(db: Session):
        payload = ProductCreate(
            name=name,
            sku=sku,
            category_id=category_id,
            base_unit_id=base_unit_id,
            supplier_id=supplier_id,
            description=description,
            initial_stock=qty,
            min_stock_level=min_level,
        )
        created = product_service.create_product(db, payload)
        return _serialize_product(created)

    return _run_tool(_op)


@mcp.tool()
def update_product(
    product_id: int,
    name: str | None = None,
    sku: str | None = None,
    description: str | None = None,
    category_id: int | None = None,
    base_unit_id: int | None = None,
    supplier_id: int | None = None,
    is_active: bool | None = None,
) -> dict[str, Any]:
    """Update an existing product's metadata, category, unit, supplier, or active state."""
    updates: dict[str, Any] = {}
    for field_name, val in (
        ("name", name),
        ("sku", sku),
        ("description", description),
        ("category_id", category_id),
        ("base_unit_id", base_unit_id),
        ("supplier_id", supplier_id),
        ("is_active", is_active),
    ):
        if val is not None:
            updates[field_name] = val

    if not updates:
        raise ToolError("Provide at least one field to update.")

    def _op(db: Session):
        payload = ProductUpdate(**updates)
        updated = product_service.update_product(db, product_id, payload)
        return _serialize_product(updated)

    return _run_tool(_op)


@mcp.tool()
def get_inventory(
    search: str | None = None,
    category_id: int | None = None,
    supplier_id: int | None = None,
    low_stock_only: bool = False,
    active_only: bool = True,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Retrieve current inventory balances per product variant."""
    if limit < 1 or limit > 500:
        raise ToolError("limit must be between 1 and 500.")

    def _op(db: Session):
        items = inventory_service.list_inventory(
            db,
            search=search,
            category_id=category_id,
            supplier_id=supplier_id,
            low_stock_only=low_stock_only,
            active_only=active_only,
            limit=limit,
        )
        return [_serialize_inventory_item(item) for item in items]

    return _run_tool(_op)


@mcp.tool()
def stock_in(
    variant_id: int,
    quantity: float,
    packaging_id: int | None = None,
    supplier_id: int | None = None,
    notes: str | None = None,
) -> dict[str, Any]:
    """Receive incoming stock for a product variant (optionally using a packaging multiplier)."""
    qty = _to_decimal(quantity, "quantity")
    if qty <= 0:
        raise ToolError("quantity must be greater than 0.")

    def _op(db: Session):
        payload = StockInRequest(
            variant_id=variant_id,
            quantity=qty,
            packaging_id=packaging_id,
            supplier_id=supplier_id,
            notes=notes,
        )
        item = inventory_service.stock_in(db, payload)
        return _serialize_inventory_item(item)

    return _run_tool(_op)


@mcp.tool()
def stock_out(
    variant_id: int,
    quantity: float,
    packaging_id: int | None = None,
    notes: str | None = None,
) -> dict[str, Any]:
    """Issue outgoing stock for a product variant; rejects if available stock is insufficient."""
    qty = _to_decimal(quantity, "quantity")
    if qty <= 0:
        raise ToolError("quantity must be greater than 0.")

    def _op(db: Session):
        payload = StockOutRequest(
            variant_id=variant_id,
            quantity=qty,
            packaging_id=packaging_id,
            notes=notes,
        )
        item = inventory_service.stock_out(db, payload)
        return _serialize_inventory_item(item)

    return _run_tool(_op)


@mcp.tool()
def adjust_stock(
    variant_id: int,
    quantity: float,
    min_stock_level: float | None = None,
    notes: str | None = None,
) -> dict[str, Any]:
    """Correct a variant's stock balance to an exact physical count (quantity >= 0)."""
    qty = _to_decimal(quantity, "quantity")
    if qty < 0:
        raise ToolError("quantity cannot be negative.")
    min_level = (
        _to_decimal(min_stock_level, "min_stock_level")
        if min_stock_level is not None
        else None
    )
    if min_level is not None and min_level < 0:
        raise ToolError("min_stock_level cannot be negative.")

    def _op(db: Session):
        payload = StockAdjustRequest(
            variant_id=variant_id,
            new_quantity=qty,
            min_stock_level=min_level,
            notes=notes,
        )
        item = inventory_service.adjust_stock(db, payload)
        return _serialize_inventory_item(item)

    return _run_tool(_op)


@mcp.tool()
def get_low_stock(
    category_id: int | None = None,
    supplier_id: int | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Retrieve active product variants whose stock is at or below min_stock_level."""
    if limit < 1 or limit > 500:
        raise ToolError("limit must be between 1 and 500.")

    def _op(db: Session):
        items = inventory_service.get_low_stock_items(
            db,
            category_id=category_id,
            supplier_id=supplier_id,
            limit=limit,
        )
        return [_serialize_inventory_item(item) for item in items]

    return _run_tool(_op)


@mcp.tool()
def list_stock_transactions(
    variant_id: int | None = None,
    supplier_id: int | None = None,
    transaction_type: Literal["IN", "OUT", "ADJUSTMENT"] | None = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """List recent stock movement transactions (IN, OUT, ADJUSTMENT)."""
    if limit < 1 or limit > 500:
        raise ToolError("limit must be between 1 and 500.")

    def _op(db: Session):
        tx_type = StockTransactionType(transaction_type) if transaction_type else None
        txs = inventory_service.list_transactions(
            db,
            variant_id=variant_id,
            supplier_id=supplier_id,
            transaction_type=tx_type,
            limit=limit,
        )
        return [_serialize_transaction(tx) for tx in txs]

    return _run_tool(_op)


@mcp.tool()
def list_suppliers(
    search: str | None = None,
    active_only: bool = True,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """List textile and material suppliers."""
    if limit < 1 or limit > 500:
        raise ToolError("limit must be between 1 and 500.")

    def _op(db: Session):
        suppliers = supplier_service.list_suppliers(
            db, search=search, active_only=active_only, limit=limit
        )
        return [
            SupplierResponse.model_validate(s).model_dump(mode="json")
            for s in suppliers
        ]

    return _run_tool(_op)


@mcp.tool()
def create_supplier(
    name: str,
    phone: str | None = None,
    email: str | None = None,
    address: str | None = None,
    gst_number: str | None = None,
) -> dict[str, Any]:
    """Create a new supplier record."""

    def _op(db: Session):
        created = supplier_service.create_supplier(
            db,
            SupplierCreate(
                name=name,
                phone=phone,
                email=email,
                address=address,
                gst_number=gst_number,
            ),
        )
        return SupplierResponse.model_validate(created).model_dump(mode="json")

    return _run_tool(_op)


@mcp.tool()
def update_supplier(
    supplier_id: int,
    name: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    address: str | None = None,
    gst_number: str | None = None,
    is_active: bool | None = None,
) -> dict[str, Any]:
    """Update an existing supplier's details or active status."""
    updates: dict[str, Any] = {}
    for field_name, val in (
        ("name", name),
        ("phone", phone),
        ("email", email),
        ("address", address),
        ("gst_number", gst_number),
        ("is_active", is_active),
    ):
        if val is not None:
            updates[field_name] = val

    if not updates:
        raise ToolError("Provide at least one field to update.")

    def _op(db: Session):
        updated = supplier_service.update_supplier(
            db, supplier_id, SupplierUpdate(**updates)
        )
        return SupplierResponse.model_validate(updated).model_dump(mode="json")

    return _run_tool(_op)


@mcp.tool()
def list_categories(active_only: bool = True) -> list[dict[str, Any]]:
    """List available product categories (for resolving category_id)."""

    def _op(db: Session):
        query = db.query(Category)
        if active_only:
            query = query.filter(Category.is_active.is_(True))
        rows = query.order_by(Category.id).all()
        return [
            {
                "id": c.id,
                "name": c.name,
                "description": c.description,
                "is_active": c.is_active,
            }
            for c in rows
        ]

    return _run_tool(_op)


@mcp.tool()
def list_units(active_only: bool = True) -> list[dict[str, Any]]:
    """List available measurement units (for resolving base_unit_id)."""

    def _op(db: Session):
        query = db.query(Unit)
        if active_only:
            query = query.filter(Unit.is_active.is_(True))
        rows = query.order_by(Unit.id).all()
        return [
            {
                "id": u.id,
                "name": u.name,
                "abbreviation": u.abbreviation,
                "unit_type": u.unit_type,
                "is_active": u.is_active,
            }
            for u in rows
        ]

    return _run_tool(_op)


def _build_transport_security() -> TransportSecuritySettings:
    allowed_hosts = settings.mcp_allowed_hosts_list
    if "*" in allowed_hosts:
        return TransportSecuritySettings(enable_dns_rebinding_protection=False)
    return TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=allowed_hosts,
    )


def create_mcp_http_app(
    *,
    streamable_http_path: str = "/mcp",
    stateless_http: bool | None = None,
):
    """Build the Starlette Streamable HTTP ASGI application for MCP."""
    return mcp.streamable_http_app(
        streamable_http_path=streamable_http_path,
        stateless_http=(
            settings.MCP_STATELESS if stateless_http is None else stateless_http
        ),
        transport_security=_build_transport_security(),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Run StitchStock MCP Server")
    parser.add_argument(
        "--transport",
        choices=["streamable-http", "stdio"],
        default="streamable-http",
        help="MCP transport protocol (default: streamable-http)",
    )
    parser.add_argument("--host", default="0.0.0.0", help="Bind host for HTTP mode")
    parser.add_argument("--port", type=int, default=8001, help="Bind port for HTTP mode")
    args = parser.parse_args()

    if args.transport == "stdio":
        mcp.run(transport="stdio")
    else:
        import uvicorn

        from app.mcp.auth import MCPApiKeyMiddleware

        http_app = MCPApiKeyMiddleware(
            create_mcp_http_app(streamable_http_path="/mcp"),
            settings.MCP_API_KEY,
        )
        uvicorn.run(http_app, host=args.host, port=args.port)


if __name__ == "__main__":
    main()

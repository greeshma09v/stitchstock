from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models.inventory import Inventory
from app.models.product import Product
from app.models.product_packaging import ProductPackaging
from app.models.product_variant import ProductVariant
from app.models.stock_transaction import StockTransaction, StockTransactionType
from app.models.supplier import Supplier
from app.schemas.inventory import (
    InventoryDetailResponse,
    InventoryThresholdUpdate,
    StockAdjustRequest,
    StockInRequest,
    StockOutRequest,
    StockTransactionResponse,
)
from app.services.exceptions import DomainValidationError, NotFoundError

QUANT_3DP = Decimal("0.001")


def _q3(value: Decimal) -> Decimal:
    return Decimal(value).quantize(QUANT_3DP, rounding=ROUND_HALF_UP)


def _get_variant_or_404(db: Session, variant_id: int) -> ProductVariant:
    variant = (
        db.query(ProductVariant)
        .options(
            joinedload(ProductVariant.product).joinedload(Product.category),
            joinedload(ProductVariant.product).joinedload(Product.base_unit),
            joinedload(ProductVariant.product).joinedload(Product.supplier),
        )
        .filter(ProductVariant.id == variant_id)
        .first()
    )
    if not variant:
        raise NotFoundError(f"Product variant {variant_id} not found")
    return variant


def _get_or_create_inventory_locked(db: Session, variant_id: int) -> Inventory:
    inventory = (
        db.query(Inventory)
        .filter(Inventory.variant_id == variant_id)
        .with_for_update()
        .first()
    )
    if inventory is None:
        inventory = Inventory(
            variant_id=variant_id,
            quantity_on_hand=Decimal("0.000"),
            min_stock_level=Decimal("0.000"),
        )
        db.add(inventory)
        db.flush()
    return inventory


def _resolve_base_quantity(
    db: Session,
    *,
    variant_id: int,
    quantity: Decimal,
    packaging_id: int | None,
) -> Decimal:
    if packaging_id is None:
        return _q3(quantity)

    packaging = (
        db.query(ProductPackaging)
        .filter(
            ProductPackaging.id == packaging_id,
            ProductPackaging.variant_id == variant_id,
        )
        .first()
    )
    if not packaging:
        raise NotFoundError(
            f"Packaging option {packaging_id} not found for variant {variant_id}"
        )
    return _q3(Decimal(quantity) * Decimal(packaging.quantity_in_base_unit))


def _to_inventory_detail(inventory: Inventory) -> InventoryDetailResponse:
    variant = inventory.variant
    product = variant.product
    qty = _q3(inventory.quantity_on_hand)
    min_level = _q3(inventory.min_stock_level)
    shortage = max(Decimal("0.000"), min_level - qty)

    return InventoryDetailResponse(
        id=inventory.id,
        variant_id=variant.id,
        product_id=product.id,
        product_name=product.name,
        product_sku=product.sku,
        variant_sku=variant.sku,
        color=variant.color,
        width=variant.width,
        size=variant.size,
        category_id=product.category_id,
        category_name=product.category.name if product.category else None,
        base_unit_id=product.base_unit_id,
        unit_name=product.base_unit.name if product.base_unit else None,
        unit_abbreviation=product.base_unit.abbreviation if product.base_unit else None,
        supplier_id=product.supplier_id,
        supplier_name=product.supplier.name if product.supplier else None,
        is_product_active=product.is_active,
        is_variant_active=variant.is_active,
        quantity_on_hand=qty,
        min_stock_level=min_level,
        is_low_stock=qty <= min_level,
        shortage_amount=shortage,
        updated_at=inventory.updated_at,
    )


def _to_transaction_response(tx: StockTransaction) -> StockTransactionResponse:
    variant = tx.variant
    product = variant.product
    return StockTransactionResponse(
        id=tx.id,
        variant_id=tx.variant_id,
        product_id=product.id,
        product_name=product.name,
        variant_sku=variant.sku,
        color=variant.color,
        width=variant.width,
        size=variant.size,
        unit_abbreviation=product.base_unit.abbreviation if product.base_unit else None,
        supplier_id=tx.supplier_id,
        supplier_name=tx.supplier.name if tx.supplier else None,
        transaction_type=StockTransactionType(tx.transaction_type),
        quantity_delta=_q3(tx.quantity_delta),
        balance_after=_q3(tx.balance_after),
        notes=tx.notes,
        created_by_id=tx.created_by_id,
        created_by_name=tx.created_by.display_name if tx.created_by else None,
        created_at=tx.created_at,
    )


def _base_inventory_query(db: Session):
    return (
        db.query(Inventory)
        .join(Inventory.variant)
        .join(ProductVariant.product)
        .options(
            joinedload(Inventory.variant)
            .joinedload(ProductVariant.product)
            .joinedload(Product.category),
            joinedload(Inventory.variant)
            .joinedload(ProductVariant.product)
            .joinedload(Product.base_unit),
            joinedload(Inventory.variant)
            .joinedload(ProductVariant.product)
            .joinedload(Product.supplier),
        )
    )


def list_inventory(
    db: Session,
    *,
    search: str | None = None,
    category_id: int | None = None,
    supplier_id: int | None = None,
    low_stock_only: bool = False,
    active_only: bool = True,
    skip: int = 0,
    limit: int = 100,
) -> list[InventoryDetailResponse]:
    query = _base_inventory_query(db)

    if active_only:
        query = query.filter(
            Product.is_active.is_(True),
            ProductVariant.is_active.is_(True),
        )
    if category_id is not None:
        query = query.filter(Product.category_id == category_id)
    if supplier_id is not None:
        query = query.filter(Product.supplier_id == supplier_id)
    if low_stock_only:
        query = query.filter(Inventory.quantity_on_hand <= Inventory.min_stock_level)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(term),
                Product.sku.ilike(term),
                ProductVariant.sku.ilike(term),
                ProductVariant.color.ilike(term),
            )
        )

    if low_stock_only:
        query = query.order_by(
            (Inventory.min_stock_level - Inventory.quantity_on_hand).desc(),
            Inventory.quantity_on_hand.asc(),
            Inventory.id.asc(),
        )
    else:
        query = query.order_by(Product.name.asc(), ProductVariant.id.asc())

    rows = query.offset(skip).limit(limit).all()
    return [_to_inventory_detail(row) for row in rows]


def get_low_stock_items(
    db: Session,
    *,
    category_id: int | None = None,
    supplier_id: int | None = None,
    limit: int = 100,
) -> list[InventoryDetailResponse]:
    return list_inventory(
        db,
        category_id=category_id,
        supplier_id=supplier_id,
        low_stock_only=True,
        active_only=True,
        limit=limit,
    )


def get_variant_inventory(db: Session, variant_id: int) -> InventoryDetailResponse:
    _get_variant_or_404(db, variant_id)
    row = _base_inventory_query(db).filter(Inventory.variant_id == variant_id).first()
    if row is None:
        row = Inventory(
            variant_id=variant_id,
            quantity_on_hand=Decimal("0.000"),
            min_stock_level=Decimal("0.000"),
        )
        db.add(row)
        db.commit()
        row = _base_inventory_query(db).filter(Inventory.variant_id == variant_id).first()
    return _to_inventory_detail(row)


def update_min_stock_level(
    db: Session, variant_id: int, data: InventoryThresholdUpdate
) -> InventoryDetailResponse:
    _get_variant_or_404(db, variant_id)
    inventory = _get_or_create_inventory_locked(db, variant_id)
    inventory.min_stock_level = _q3(data.min_stock_level)
    db.commit()
    return get_variant_inventory(db, variant_id)


def stock_in(
    db: Session, data: StockInRequest, *, actor_id: int | None = None
) -> InventoryDetailResponse:
    variant = _get_variant_or_404(db, data.variant_id)
    supplier_id = data.supplier_id if data.supplier_id is not None else variant.product.supplier_id

    if supplier_id is not None:
        if not db.query(Supplier.id).filter(Supplier.id == supplier_id).first():
            raise NotFoundError(f"Supplier {supplier_id} not found")

    delta = _resolve_base_quantity(
        db,
        variant_id=data.variant_id,
        quantity=data.quantity,
        packaging_id=data.packaging_id,
    )
    if delta <= 0:
        raise DomainValidationError("Stock-in quantity must be greater than 0")

    inventory = _get_or_create_inventory_locked(db, data.variant_id)
    new_balance = _q3(Decimal(inventory.quantity_on_hand) + delta)
    inventory.quantity_on_hand = new_balance

    db.add(
        StockTransaction(
            variant_id=data.variant_id,
            supplier_id=supplier_id,
            transaction_type=StockTransactionType.IN.value,
            quantity_delta=delta,
            balance_after=new_balance,
            notes=data.notes,
            created_by_id=actor_id,
        )
    )
    db.commit()
    return get_variant_inventory(db, data.variant_id)


def stock_out(
    db: Session, data: StockOutRequest, *, actor_id: int | None = None
) -> InventoryDetailResponse:
    _get_variant_or_404(db, data.variant_id)
    delta_mag = _resolve_base_quantity(
        db,
        variant_id=data.variant_id,
        quantity=data.quantity,
        packaging_id=data.packaging_id,
    )
    if delta_mag <= 0:
        raise DomainValidationError("Stock-out quantity must be greater than 0")

    inventory = _get_or_create_inventory_locked(db, data.variant_id)
    current_qty = _q3(inventory.quantity_on_hand)
    new_balance = _q3(current_qty - delta_mag)
    if new_balance < 0:
        raise DomainValidationError(
            f"Insufficient stock for variant {data.variant_id}: "
            f"available {current_qty}, requested {delta_mag}"
        )

    inventory.quantity_on_hand = new_balance
    db.add(
        StockTransaction(
            variant_id=data.variant_id,
            supplier_id=None,
            transaction_type=StockTransactionType.OUT.value,
            quantity_delta=-delta_mag,
            balance_after=new_balance,
            notes=data.notes,
            created_by_id=actor_id,
        )
    )
    db.commit()
    return get_variant_inventory(db, data.variant_id)


def adjust_stock(
    db: Session, data: StockAdjustRequest, *, actor_id: int | None = None
) -> InventoryDetailResponse:
    _get_variant_or_404(db, data.variant_id)
    inventory = _get_or_create_inventory_locked(db, data.variant_id)

    current_qty = _q3(inventory.quantity_on_hand)
    target_qty = _q3(data.new_quantity)
    delta = _q3(target_qty - current_qty)

    if data.min_stock_level is not None:
        inventory.min_stock_level = _q3(data.min_stock_level)

    if delta != 0:
        inventory.quantity_on_hand = target_qty
        db.add(
            StockTransaction(
                variant_id=data.variant_id,
                supplier_id=None,
                transaction_type=StockTransactionType.ADJUSTMENT.value,
                quantity_delta=delta,
                balance_after=target_qty,
                notes=data.notes or "Manual inventory adjustment",
                created_by_id=actor_id,
            )
        )

    db.commit()
    return get_variant_inventory(db, data.variant_id)


def list_transactions(
    db: Session,
    *,
    variant_id: int | None = None,
    supplier_id: int | None = None,
    transaction_type: StockTransactionType | None = None,
    skip: int = 0,
    limit: int = 50,
) -> list[StockTransactionResponse]:
    if variant_id is not None:
        _get_variant_or_404(db, variant_id)

    query = db.query(StockTransaction).options(
        joinedload(StockTransaction.supplier),
        joinedload(StockTransaction.created_by),
        joinedload(StockTransaction.variant)
        .joinedload(ProductVariant.product)
        .joinedload(Product.base_unit),
    )

    if variant_id is not None:
        query = query.filter(StockTransaction.variant_id == variant_id)
    if supplier_id is not None:
        query = query.filter(StockTransaction.supplier_id == supplier_id)
    if transaction_type is not None:
        query = query.filter(StockTransaction.transaction_type == transaction_type.value)

    rows = (
        query.order_by(StockTransaction.created_at.desc(), StockTransaction.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [_to_transaction_response(row) for row in rows]

from decimal import Decimal

from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.category import Category
from app.models.inventory import Inventory
from app.models.product import Product
from app.models.product_packaging import ProductPackaging
from app.models.product_variant import ProductVariant
from app.models.stock_transaction import StockTransaction, StockTransactionType
from app.models.supplier import Supplier
from app.models.unit import Unit
from app.schemas.product import (
    ProductCreate,
    ProductPackagingCreate,
    ProductPackagingUpdate,
    ProductUpdate,
    ProductVariantCreate,
    ProductVariantUpdate,
)
from app.services.exceptions import ConflictError, DomainValidationError, NotFoundError


def _product_query_options():
    return (
        joinedload(Product.category),
        joinedload(Product.base_unit),
        joinedload(Product.supplier),
        selectinload(Product.variants).selectinload(ProductVariant.packaging_options),
        selectinload(Product.variants).joinedload(ProductVariant.inventory),
    )


def _validate_product_refs(
    db: Session,
    *,
    category_id: int | None = None,
    base_unit_id: int | None = None,
    supplier_id: int | None = None,
) -> None:
    if category_id is not None:
        if not db.query(Category.id).filter(Category.id == category_id).first():
            raise NotFoundError(f"Category {category_id} not found")
    if base_unit_id is not None:
        if not db.query(Unit.id).filter(Unit.id == base_unit_id).first():
            raise NotFoundError(f"Unit {base_unit_id} not found")
    if supplier_id is not None:
        if not db.query(Supplier.id).filter(Supplier.id == supplier_id).first():
            raise NotFoundError(f"Supplier {supplier_id} not found")


def _ensure_unique_product_sku(
    db: Session, sku: str | None, exclude_product_id: int | None = None
) -> None:
    if not sku:
        return
    query = db.query(Product.id).filter(Product.sku == sku)
    if exclude_product_id is not None:
        query = query.filter(Product.id != exclude_product_id)
    if query.first():
        raise ConflictError(f"Product SKU '{sku}' already exists")


def _ensure_unique_variant_sku(
    db: Session, sku: str | None, exclude_variant_id: int | None = None
) -> None:
    if not sku:
        return
    query = db.query(ProductVariant.id).filter(ProductVariant.sku == sku)
    if exclude_variant_id is not None:
        query = query.filter(ProductVariant.id != exclude_variant_id)
    if query.first():
        raise ConflictError(f"Variant SKU '{sku}' already exists")


def _validate_packaging_list(options: list[ProductPackagingCreate]) -> None:
    default_count = sum(1 for opt in options if opt.is_default)
    if default_count > 1:
        raise DomainValidationError(
            "A product variant cannot have more than one default packaging option"
        )


def _create_variant_with_stock(
    db: Session,
    *,
    product_id: int,
    supplier_id: int | None,
    variant_data: ProductVariantCreate,
) -> ProductVariant:
    _ensure_unique_variant_sku(db, variant_data.sku)
    _validate_packaging_list(variant_data.packaging_options)

    variant = ProductVariant(
        product_id=product_id,
        color=variant_data.color,
        width=variant_data.width,
        size=variant_data.size,
        sku=variant_data.sku,
        is_active=variant_data.is_active,
    )
    db.add(variant)
    db.flush()

    for pkg_data in variant_data.packaging_options:
        db.add(
            ProductPackaging(
                variant_id=variant.id,
                package_name=pkg_data.package_name,
                quantity_in_base_unit=pkg_data.quantity_in_base_unit,
                is_default=pkg_data.is_default,
                is_active=pkg_data.is_active,
            )
        )

    initial_qty = Decimal(variant_data.initial_stock)
    min_level = Decimal(variant_data.min_stock_level)
    db.add(
        Inventory(
            variant_id=variant.id,
            quantity_on_hand=initial_qty,
            min_stock_level=min_level,
        )
    )

    if initial_qty > 0:
        db.add(
            StockTransaction(
                variant_id=variant.id,
                supplier_id=supplier_id,
                transaction_type=StockTransactionType.IN.value,
                quantity_delta=initial_qty,
                balance_after=initial_qty,
                notes="Initial opening stock",
            )
        )

    return variant


def create_product(db: Session, data: ProductCreate) -> Product:
    _validate_product_refs(
        db,
        category_id=data.category_id,
        base_unit_id=data.base_unit_id,
        supplier_id=data.supplier_id,
    )
    _ensure_unique_product_sku(db, data.sku)

    variants_input = data.variants
    if variants_input:
        seen_skus: set[str] = set()
        for v in variants_input:
            if v.sku:
                if v.sku in seen_skus:
                    raise ConflictError(f"Duplicate variant SKU '{v.sku}' in request")
                seen_skus.add(v.sku)
    else:
        variants_input = [
            ProductVariantCreate(
                initial_stock=data.initial_stock,
                min_stock_level=data.min_stock_level,
            )
        ]

    product = Product(
        name=data.name,
        sku=data.sku,
        description=data.description,
        category_id=data.category_id,
        base_unit_id=data.base_unit_id,
        supplier_id=data.supplier_id,
        is_active=data.is_active,
    )
    db.add(product)
    db.flush()

    for variant_data in variants_input:
        _create_variant_with_stock(
            db,
            product_id=product.id,
            supplier_id=product.supplier_id,
            variant_data=variant_data,
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not create product due to duplicate SKU or constraint violation") from exc

    return get_product(db, product.id)


def list_products(
    db: Session,
    *,
    search: str | None = None,
    category_id: int | None = None,
    supplier_id: int | None = None,
    active_only: bool = False,
    skip: int = 0,
    limit: int = 100,
) -> list[Product]:
    query = db.query(Product).options(*_product_query_options())

    if active_only:
        query = query.filter(Product.is_active.is_(True))
    if category_id is not None:
        query = query.filter(Product.category_id == category_id)
    if supplier_id is not None:
        query = query.filter(Product.supplier_id == supplier_id)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(term),
                Product.sku.ilike(term),
                Product.description.ilike(term),
                Product.variants.any(
                    or_(
                        ProductVariant.sku.ilike(term),
                        ProductVariant.color.ilike(term),
                    )
                ),
            )
        )

    return query.order_by(Product.id).offset(skip).limit(limit).all()


def get_product(db: Session, product_id: int) -> Product:
    product = (
        db.query(Product)
        .options(*_product_query_options())
        .filter(Product.id == product_id)
        .first()
    )
    if not product:
        raise NotFoundError(f"Product {product_id} not found")
    return product


def get_product_by_sku(db: Session, sku: str) -> Product:
    product = (
        db.query(Product)
        .options(*_product_query_options())
        .filter(Product.sku == sku.strip())
        .first()
    )
    if not product:
        raise NotFoundError(f"Product with SKU '{sku}' not found")
    return product


def update_product(db: Session, product_id: int, data: ProductUpdate) -> Product:
    product = get_product(db, product_id)
    update_data = data.model_dump(exclude_unset=True)

    _validate_product_refs(
        db,
        category_id=update_data.get("category_id"),
        base_unit_id=update_data.get("base_unit_id"),
        supplier_id=update_data.get("supplier_id"),
    )
    if "sku" in update_data:
        _ensure_unique_product_sku(db, update_data["sku"], exclude_product_id=product_id)

    for key, value in update_data.items():
        setattr(product, key, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not update product due to duplicate SKU or constraint violation") from exc

    return get_product(db, product_id)


def delete_or_deactivate_product(db: Session, product_id: int) -> dict:
    product = get_product(db, product_id)
    variant_ids = [v.id for v in product.variants]

    has_history = False
    if variant_ids:
        has_history = (
            db.query(StockTransaction.id)
            .filter(StockTransaction.variant_id.in_(variant_ids))
            .first()
            is not None
        )
        has_stock = (
            db.query(Inventory.id)
            .filter(
                Inventory.variant_id.in_(variant_ids),
                Inventory.quantity_on_hand > 0,
            )
            .first()
            is not None
        )
        has_history = has_history or has_stock

    if has_history:
        product.is_active = False
        for variant in product.variants:
            variant.is_active = False
        db.commit()
        return {
            "message": "Product has stock or transaction history and has been deactivated",
            "id": product.id,
            "is_active": product.is_active,
        }

    db.delete(product)
    db.commit()
    return {"message": "Product deleted successfully"}


def add_variant(
    db: Session, product_id: int, data: ProductVariantCreate
) -> ProductVariant:
    product = get_product(db, product_id)
    variant = _create_variant_with_stock(
        db,
        product_id=product.id,
        supplier_id=product.supplier_id,
        variant_data=data,
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not create variant due to duplicate SKU or constraint violation") from exc

    return get_variant(db, variant.id)


def get_variant(db: Session, variant_id: int) -> ProductVariant:
    variant = (
        db.query(ProductVariant)
        .options(
            selectinload(ProductVariant.packaging_options),
            joinedload(ProductVariant.inventory),
        )
        .filter(ProductVariant.id == variant_id)
        .first()
    )
    if not variant:
        raise NotFoundError(f"Product variant {variant_id} not found")
    return variant


def update_variant(
    db: Session, variant_id: int, data: ProductVariantUpdate
) -> ProductVariant:
    variant = get_variant(db, variant_id)
    update_data = data.model_dump(exclude_unset=True)

    if "sku" in update_data:
        _ensure_unique_variant_sku(db, update_data["sku"], exclude_variant_id=variant_id)

    for key, value in update_data.items():
        setattr(variant, key, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not update variant due to duplicate SKU or constraint violation") from exc

    return get_variant(db, variant_id)


def delete_or_deactivate_variant(db: Session, variant_id: int) -> dict:
    variant = get_variant(db, variant_id)
    has_history = (
        db.query(StockTransaction.id)
        .filter(StockTransaction.variant_id == variant_id)
        .first()
        is not None
    )
    has_stock = variant.inventory is not None and variant.inventory.quantity_on_hand > 0

    if has_history or has_stock:
        variant.is_active = False
        db.commit()
        return {
            "message": "Variant has stock or transaction history and has been deactivated",
            "id": variant.id,
            "is_active": variant.is_active,
        }

    db.delete(variant)
    db.commit()
    return {"message": "Product variant deleted successfully"}


def add_packaging(
    db: Session, variant_id: int, data: ProductPackagingCreate
) -> ProductPackaging:
    get_variant(db, variant_id)

    if data.is_default:
        db.query(ProductPackaging).filter(
            ProductPackaging.variant_id == variant_id,
            ProductPackaging.is_default.is_(True),
        ).update({"is_default": False}, synchronize_session=False)
        db.flush()

    packaging = ProductPackaging(
        variant_id=variant_id,
        package_name=data.package_name,
        quantity_in_base_unit=data.quantity_in_base_unit,
        is_default=data.is_default,
        is_active=data.is_active,
    )
    db.add(packaging)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not add packaging option due to constraint conflict") from exc

    db.refresh(packaging)
    return packaging


def update_packaging(
    db: Session, packaging_id: int, data: ProductPackagingUpdate
) -> ProductPackaging:
    packaging = (
        db.query(ProductPackaging)
        .filter(ProductPackaging.id == packaging_id)
        .first()
    )
    if not packaging:
        raise NotFoundError(f"Packaging option {packaging_id} not found")

    update_data = data.model_dump(exclude_unset=True)

    if update_data.get("is_default") is True:
        db.query(ProductPackaging).filter(
            ProductPackaging.variant_id == packaging.variant_id,
            ProductPackaging.id != packaging_id,
            ProductPackaging.is_default.is_(True),
        ).update({"is_default": False}, synchronize_session=False)
        db.flush()

    for key, value in update_data.items():
        setattr(packaging, key, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not update packaging option due to constraint conflict") from exc

    db.refresh(packaging)
    return packaging


def delete_packaging(db: Session, packaging_id: int) -> dict:
    packaging = (
        db.query(ProductPackaging)
        .filter(ProductPackaging.id == packaging_id)
        .first()
    )
    if not packaging:
        raise NotFoundError(f"Packaging option {packaging_id} not found")

    db.delete(packaging)
    db.commit()
    return {"message": "Packaging option deleted successfully"}

from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.stock_transaction import StockTransaction
from app.models.supplier import Supplier
from app.schemas.supplier import SupplierCreate, SupplierUpdate
from app.services.exceptions import ConflictError, NotFoundError


def create_supplier(db: Session, data: SupplierCreate) -> Supplier:
    supplier = Supplier(**data.model_dump())
    db.add(supplier)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not create supplier due to a constraint conflict") from exc
    db.refresh(supplier)
    return supplier


def list_suppliers(
    db: Session,
    *,
    search: str | None = None,
    active_only: bool = False,
    skip: int = 0,
    limit: int = 100,
) -> list[Supplier]:
    query = db.query(Supplier)
    if active_only:
        query = query.filter(Supplier.is_active.is_(True))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Supplier.name.ilike(term),
                Supplier.phone.ilike(term),
                Supplier.email.ilike(term),
                Supplier.gst_number.ilike(term),
            )
        )
    return query.order_by(Supplier.id).offset(skip).limit(limit).all()


def get_supplier(db: Session, supplier_id: int) -> Supplier:
    supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not supplier:
        raise NotFoundError(f"Supplier {supplier_id} not found")
    return supplier


def update_supplier(db: Session, supplier_id: int, data: SupplierUpdate) -> Supplier:
    supplier = get_supplier(db, supplier_id)
    update_data = data.model_dump(exclude_unset=True)

    for key, value in update_data.items():
        setattr(supplier, key, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("Could not update supplier due to a constraint conflict") from exc
    db.refresh(supplier)
    return supplier


def delete_or_deactivate_supplier(db: Session, supplier_id: int) -> dict:
    supplier = get_supplier(db, supplier_id)

    has_products = db.query(Product.id).filter(Product.supplier_id == supplier_id).first() is not None
    has_transactions = (
        db.query(StockTransaction.id).filter(StockTransaction.supplier_id == supplier_id).first()
        is not None
    )

    if has_products or has_transactions:
        supplier.is_active = False
        db.commit()
        db.refresh(supplier)
        return {
            "message": "Supplier is referenced by products or stock history and has been deactivated",
            "id": supplier.id,
            "is_active": supplier.is_active,
        }

    db.delete(supplier)
    db.commit()
    return {"message": "Supplier deleted successfully"}

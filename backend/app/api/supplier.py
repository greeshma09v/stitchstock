from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_owner
from app.db.database import get_db
from app.schemas.supplier import SupplierCreate, SupplierResponse, SupplierUpdate
from app.services import supplier_service

OWNER_ONLY = [Depends(require_owner)]

router = APIRouter(
    prefix="/suppliers",
    tags=["Suppliers"],
)


@router.post("/", response_model=SupplierResponse, status_code=status.HTTP_201_CREATED, dependencies=OWNER_ONLY)
def create_supplier(supplier: SupplierCreate, db: Session = Depends(get_db)):
    return supplier_service.create_supplier(db, supplier)


@router.get("/", response_model=list[SupplierResponse])
def get_suppliers(
    search: str | None = None,
    active_only: bool = False,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return supplier_service.list_suppliers(
        db,
        search=search,
        active_only=active_only,
        skip=skip,
        limit=limit,
    )


@router.get("/{supplier_id}", response_model=SupplierResponse)
def get_supplier(supplier_id: int, db: Session = Depends(get_db)):
    return supplier_service.get_supplier(db, supplier_id)


@router.put("/{supplier_id}", response_model=SupplierResponse, dependencies=OWNER_ONLY)
def update_supplier(
    supplier_id: int,
    supplier_data: SupplierUpdate,
    db: Session = Depends(get_db),
):
    return supplier_service.update_supplier(db, supplier_id, supplier_data)


@router.delete("/{supplier_id}", dependencies=OWNER_ONLY)
def delete_supplier(supplier_id: int, db: Session = Depends(get_db)):
    return supplier_service.delete_or_deactivate_supplier(db, supplier_id)

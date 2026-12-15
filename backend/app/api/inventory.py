from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_owner
from app.db.database import get_db
from app.models.user import User
from app.models.stock_transaction import StockTransactionType
from app.schemas.inventory import (
    InventoryDetailResponse,
    InventoryThresholdUpdate,
    StockAdjustRequest,
    StockInRequest,
    StockOutRequest,
    StockTransactionResponse,
)
from app.services import inventory_service

router = APIRouter(
    prefix="/inventory",
    tags=["Inventory"],
)


@router.get("/", response_model=list[InventoryDetailResponse])
def get_inventory(
    search: str | None = None,
    category_id: int | None = None,
    supplier_id: int | None = None,
    low_stock_only: bool = False,
    active_only: bool = True,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return inventory_service.list_inventory(
        db,
        search=search,
        category_id=category_id,
        supplier_id=supplier_id,
        low_stock_only=low_stock_only,
        active_only=active_only,
        skip=skip,
        limit=limit,
    )


@router.get("/low-stock", response_model=list[InventoryDetailResponse])
def get_low_stock(
    category_id: int | None = None,
    supplier_id: int | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return inventory_service.get_low_stock_items(
        db,
        category_id=category_id,
        supplier_id=supplier_id,
        limit=limit,
    )


@router.get("/transactions", response_model=list[StockTransactionResponse])
def get_all_transactions(
    variant_id: int | None = None,
    supplier_id: int | None = None,
    transaction_type: StockTransactionType | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return inventory_service.list_transactions(
        db,
        variant_id=variant_id,
        supplier_id=supplier_id,
        transaction_type=transaction_type,
        skip=skip,
        limit=limit,
    )


@router.post("/stock-in", response_model=InventoryDetailResponse)
def stock_in(
    payload: StockInRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return inventory_service.stock_in(db, payload, actor_id=user.id)


@router.post("/stock-out", response_model=InventoryDetailResponse)
def stock_out(
    payload: StockOutRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return inventory_service.stock_out(db, payload, actor_id=user.id)


@router.post("/adjust", response_model=InventoryDetailResponse)
def adjust_stock(
    payload: StockAdjustRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_owner),
):
    return inventory_service.adjust_stock(db, payload, actor_id=user.id)


@router.get("/{variant_id}", response_model=InventoryDetailResponse)
def get_variant_inventory(variant_id: int, db: Session = Depends(get_db)):
    return inventory_service.get_variant_inventory(db, variant_id)


@router.put(
    "/{variant_id}/threshold",
    response_model=InventoryDetailResponse,
    dependencies=[Depends(require_owner)],
)
def update_min_stock(
    variant_id: int,
    payload: InventoryThresholdUpdate,
    db: Session = Depends(get_db),
):
    return inventory_service.update_min_stock_level(db, variant_id, payload)


@router.get("/{variant_id}/transactions", response_model=list[StockTransactionResponse])
def get_variant_transactions(
    variant_id: int,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return inventory_service.list_transactions(
        db,
        variant_id=variant_id,
        skip=skip,
        limit=limit,
    )

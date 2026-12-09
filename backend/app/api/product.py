from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.schemas.product import (
    ProductCreate,
    ProductPackagingCreate,
    ProductPackagingResponse,
    ProductPackagingUpdate,
    ProductResponse,
    ProductUpdate,
    ProductVariantCreate,
    ProductVariantResponse,
    ProductVariantUpdate,
)
from app.services import product_service

router = APIRouter(
    prefix="/products",
    tags=["Products"],
)


@router.post("/", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(product: ProductCreate, db: Session = Depends(get_db)):
    return product_service.create_product(db, product)


@router.get("/", response_model=list[ProductResponse])
def get_products(
    search: str | None = None,
    category_id: int | None = None,
    supplier_id: int | None = None,
    active_only: bool = False,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return product_service.list_products(
        db,
        search=search,
        category_id=category_id,
        supplier_id=supplier_id,
        active_only=active_only,
        skip=skip,
        limit=limit,
    )


@router.get("/{product_id}", response_model=ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db)):
    return product_service.get_product(db, product_id)


@router.put("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    product_data: ProductUpdate,
    db: Session = Depends(get_db),
):
    return product_service.update_product(db, product_id, product_data)


@router.delete("/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db)):
    return product_service.delete_or_deactivate_product(db, product_id)


@router.post(
    "/{product_id}/variants",
    response_model=ProductVariantResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_variant(
    product_id: int,
    variant_data: ProductVariantCreate,
    db: Session = Depends(get_db),
):
    return product_service.add_variant(db, product_id, variant_data)


@router.put("/variants/{variant_id}", response_model=ProductVariantResponse)
def update_variant(
    variant_id: int,
    variant_data: ProductVariantUpdate,
    db: Session = Depends(get_db),
):
    return product_service.update_variant(db, variant_id, variant_data)


@router.delete("/variants/{variant_id}")
def delete_variant(variant_id: int, db: Session = Depends(get_db)):
    return product_service.delete_or_deactivate_variant(db, variant_id)


@router.post(
    "/variants/{variant_id}/packaging",
    response_model=ProductPackagingResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_packaging(
    variant_id: int,
    packaging_data: ProductPackagingCreate,
    db: Session = Depends(get_db),
):
    return product_service.add_packaging(db, variant_id, packaging_data)


@router.put("/packaging/{packaging_id}", response_model=ProductPackagingResponse)
def update_packaging(
    packaging_id: int,
    packaging_data: ProductPackagingUpdate,
    db: Session = Depends(get_db),
):
    return product_service.update_packaging(db, packaging_id, packaging_data)


@router.delete("/packaging/{packaging_id}")
def delete_packaging(packaging_id: int, db: Session = Depends(get_db)):
    return product_service.delete_packaging(db, packaging_id)

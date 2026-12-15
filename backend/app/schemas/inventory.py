from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.stock_transaction import StockTransactionType


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class StockInRequest(BaseModel):
    variant_id: int
    quantity: Decimal = Field(..., gt=0, max_digits=12, decimal_places=3)
    packaging_id: int | None = None
    supplier_id: int | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("notes")
    @classmethod
    def normalize_notes(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class StockOutRequest(BaseModel):
    variant_id: int
    quantity: Decimal = Field(..., gt=0, max_digits=12, decimal_places=3)
    packaging_id: int | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("notes")
    @classmethod
    def normalize_notes(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class StockAdjustRequest(BaseModel):
    variant_id: int
    new_quantity: Decimal = Field(..., ge=0, max_digits=12, decimal_places=3)
    min_stock_level: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=3
    )
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("notes")
    @classmethod
    def normalize_notes(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class InventoryThresholdUpdate(BaseModel):
    min_stock_level: Decimal = Field(..., ge=0, max_digits=12, decimal_places=3)


class InventoryDetailResponse(BaseModel):
    id: int
    variant_id: int
    product_id: int
    product_name: str
    product_sku: str | None = None
    variant_sku: str | None = None
    color: str | None = None
    width: str | None = None
    size: str | None = None
    category_id: int
    category_name: str | None = None
    base_unit_id: int
    unit_name: str | None = None
    unit_abbreviation: str | None = None
    supplier_id: int | None = None
    supplier_name: str | None = None
    is_product_active: bool
    is_variant_active: bool
    quantity_on_hand: Decimal
    min_stock_level: Decimal
    is_low_stock: bool
    shortage_amount: Decimal
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class StockTransactionResponse(BaseModel):
    id: int
    variant_id: int
    product_id: int
    product_name: str
    variant_sku: str | None = None
    color: str | None = None
    width: str | None = None
    size: str | None = None
    unit_abbreviation: str | None = None
    supplier_id: int | None = None
    supplier_name: str | None = None
    transaction_type: StockTransactionType
    quantity_delta: Decimal
    balance_after: Decimal
    notes: str | None = None
    created_by_id: int | None = None
    created_by_name: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

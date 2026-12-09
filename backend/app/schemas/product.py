from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.schemas.category import CategoryResponse
from app.schemas.supplier import SupplierResponse
from app.schemas.unit import UnitResponse


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class InventorySummary(BaseModel):
    id: int
    variant_id: int
    quantity_on_hand: Decimal
    min_stock_level: Decimal
    updated_at: datetime | None = None

    @computed_field
    @property
    def is_low_stock(self) -> bool:
        return self.quantity_on_hand <= self.min_stock_level

    model_config = ConfigDict(from_attributes=True)


class ProductPackagingBase(BaseModel):
    package_name: str = Field(..., min_length=1, max_length=50)
    quantity_in_base_unit: Decimal = Field(..., gt=0, max_digits=12, decimal_places=3)
    is_default: bool = False
    is_active: bool = True

    @field_validator("package_name")
    @classmethod
    def validate_package_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Package name cannot be blank")
        return stripped


class ProductPackagingCreate(ProductPackagingBase):
    pass


class ProductPackagingUpdate(BaseModel):
    package_name: str | None = Field(default=None, min_length=1, max_length=50)
    quantity_in_base_unit: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=3
    )
    is_default: bool | None = None
    is_active: bool | None = None

    @field_validator("package_name")
    @classmethod
    def validate_package_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Package name cannot be blank")
        return stripped


class ProductPackagingResponse(ProductPackagingBase):
    id: int
    variant_id: int

    model_config = ConfigDict(from_attributes=True)


class ProductVariantBase(BaseModel):
    color: str | None = Field(default=None, max_length=50)
    width: str | None = Field(default=None, max_length=50)
    size: str | None = Field(default=None, max_length=50)
    sku: str | None = Field(default=None, max_length=50)
    is_active: bool = True

    @field_validator("color", "width", "size", "sku")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class ProductVariantCreate(ProductVariantBase):
    initial_stock: Decimal = Field(
        default=Decimal("0.000"), ge=0, max_digits=12, decimal_places=3
    )
    min_stock_level: Decimal = Field(
        default=Decimal("0.000"), ge=0, max_digits=12, decimal_places=3
    )
    packaging_options: list[ProductPackagingCreate] = Field(default_factory=list)


class ProductVariantUpdate(BaseModel):
    color: str | None = Field(default=None, max_length=50)
    width: str | None = Field(default=None, max_length=50)
    size: str | None = Field(default=None, max_length=50)
    sku: str | None = Field(default=None, max_length=50)
    is_active: bool | None = None

    @field_validator("color", "width", "size", "sku")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class ProductVariantResponse(ProductVariantBase):
    id: int
    product_id: int
    created_at: datetime | None = None
    packaging_options: list[ProductPackagingResponse] = Field(default_factory=list)
    inventory: InventorySummary | None = None

    model_config = ConfigDict(from_attributes=True)


class ProductBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    sku: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=500)
    category_id: int
    base_unit_id: int
    supplier_id: int | None = None
    is_active: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Product name cannot be blank")
        return stripped

    @field_validator("sku", "description")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class ProductCreate(ProductBase):
    initial_stock: Decimal = Field(
        default=Decimal("0.000"), ge=0, max_digits=12, decimal_places=3
    )
    min_stock_level: Decimal = Field(
        default=Decimal("0.000"), ge=0, max_digits=12, decimal_places=3
    )
    variants: list[ProductVariantCreate] | None = None


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    sku: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=500)
    category_id: int | None = None
    base_unit_id: int | None = None
    supplier_id: int | None = None
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Product name cannot be blank")
        return stripped

    @field_validator("sku", "description")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class ProductResponse(ProductBase):
    id: int
    created_at: datetime | None = None
    category: CategoryResponse | None = None
    base_unit: UnitResponse | None = None
    supplier: SupplierResponse | None = None
    variants: list[ProductVariantResponse] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)

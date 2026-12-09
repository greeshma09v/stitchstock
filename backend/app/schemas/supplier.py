from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class SupplierBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=20)
    email: str | None = Field(default=None, max_length=150)
    address: str | None = Field(default=None, max_length=500)
    gst_number: str | None = Field(default=None, max_length=20)
    is_active: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Supplier name cannot be blank")
        return stripped

    @field_validator("phone", "email", "address", "gst_number")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class SupplierCreate(SupplierBase):
    pass


class SupplierUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    phone: str | None = Field(default=None, max_length=20)
    email: str | None = Field(default=None, max_length=150)
    address: str | None = Field(default=None, max_length=500)
    gst_number: str | None = Field(default=None, max_length=20)
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Supplier name cannot be blank")
        return stripped

    @field_validator("phone", "email", "address", "gst_number")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        return _strip_optional(value)


class SupplierResponse(SupplierBase):
    id: int
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)

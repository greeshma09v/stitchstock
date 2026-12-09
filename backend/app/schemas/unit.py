from pydantic import BaseModel, ConfigDict, Field, field_validator


class UnitBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)
    abbreviation: str = Field(..., min_length=1, max_length=20)
    unit_type: str = Field(..., min_length=1, max_length=30)
    is_active: bool = True

    @field_validator("name", "abbreviation", "unit_type")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank")
        return stripped


class UnitCreate(UnitBase):
    pass


class UnitUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    abbreviation: str | None = Field(default=None, min_length=1, max_length=20)
    unit_type: str | None = Field(default=None, min_length=1, max_length=30)
    is_active: bool | None = None

    @field_validator("name", "abbreviation", "unit_type")
    @classmethod
    def validate_non_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank")
        return stripped


class UnitResponse(UnitBase):
    id: int

    model_config = ConfigDict(from_attributes=True)

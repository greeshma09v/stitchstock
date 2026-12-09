from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    text,
)
from sqlalchemy.orm import relationship, validates

from app.db.base import Base


class ProductPackaging(Base):
    __tablename__ = "product_packaging"
    __table_args__ = (
        CheckConstraint(
            "quantity_in_base_unit > 0",
            name="ck_product_packaging_positive_quantity",
        ),
        Index(
            "uq_product_packaging_single_default_per_variant",
            "variant_id",
            unique=True,
            postgresql_where=text("is_default IS TRUE"),
            sqlite_where=text("is_default = 1"),
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    variant_id = Column(
        Integer,
        ForeignKey("product_variants.id"),
        nullable=False
    )

    package_name = Column(String(50), nullable=False)

    quantity_in_base_unit = Column(
        Numeric(12, 3),
        nullable=False
    )

    is_default = Column(Boolean, default=False, nullable=False)

    is_active = Column(Boolean, default=True, nullable=False)

    variant = relationship(
        "ProductVariant",
        back_populates="packaging_options"
    )

    @validates("quantity_in_base_unit")
    def validate_quantity_in_base_unit(self, key: str, value):
        if value is None or Decimal(str(value)) <= 0:
            raise ValueError("quantity_in_base_unit must be greater than 0")
        return value

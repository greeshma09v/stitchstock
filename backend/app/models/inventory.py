from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
)
from sqlalchemy.orm import relationship, validates
from sqlalchemy.sql import func

from app.db.base import Base


class Inventory(Base):
    __tablename__ = "inventory"
    __table_args__ = (
        CheckConstraint(
            "quantity_on_hand >= 0",
            name="ck_inventory_non_negative_quantity",
        ),
        CheckConstraint(
            "min_stock_level >= 0",
            name="ck_inventory_non_negative_min_stock",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    variant_id = Column(
        Integer,
        ForeignKey("product_variants.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )

    quantity_on_hand = Column(
        Numeric(12, 3),
        nullable=False,
        default=Decimal("0.000"),
        server_default="0.000",
    )

    min_stock_level = Column(
        Numeric(12, 3),
        nullable=False,
        default=Decimal("0.000"),
        server_default="0.000",
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    variant = relationship("ProductVariant", back_populates="inventory")

    @validates("quantity_on_hand", "min_stock_level")
    def validate_non_negative_decimal(self, key: str, value):
        if value is None or Decimal(str(value)) < 0:
            raise ValueError(f"{key} cannot be negative")
        return value

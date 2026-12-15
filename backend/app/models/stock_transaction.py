from decimal import Decimal
from enum import Enum

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
)
from sqlalchemy.orm import relationship, validates
from sqlalchemy.sql import func

from app.db.base import Base


class StockTransactionType(str, Enum):
    IN = "IN"
    OUT = "OUT"
    ADJUSTMENT = "ADJUSTMENT"


class StockTransaction(Base):
    __tablename__ = "stock_transactions"
    __table_args__ = (
        CheckConstraint(
            "transaction_type IN ('IN', 'OUT', 'ADJUSTMENT')",
            name="ck_stock_transaction_type",
        ),
        CheckConstraint(
            "quantity_delta <> 0",
            name="ck_stock_transaction_nonzero_delta",
        ),
        CheckConstraint(
            "balance_after >= 0",
            name="ck_stock_transaction_non_negative_balance",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)

    variant_id = Column(
        Integer,
        ForeignKey("product_variants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    supplier_id = Column(
        Integer,
        ForeignKey("suppliers.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    transaction_type = Column(String(20), nullable=False, index=True)

    quantity_delta = Column(Numeric(12, 3), nullable=False)

    balance_after = Column(Numeric(12, 3), nullable=False)

    notes = Column(String(500), nullable=True)

    created_by_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    variant = relationship("ProductVariant", back_populates="stock_transactions")

    supplier = relationship("Supplier", back_populates="stock_transactions")

    created_by = relationship("User")

    @validates("transaction_type")
    def validate_transaction_type(self, key: str, value: str | StockTransactionType) -> str:
        normalized = value.value if isinstance(value, StockTransactionType) else str(value)
        if normalized not in {t.value for t in StockTransactionType}:
            raise ValueError(f"Invalid transaction_type: {value}")
        return normalized

    @validates("quantity_delta")
    def validate_quantity_delta(self, key: str, value):
        if value is None or Decimal(str(value)) == 0:
            raise ValueError("quantity_delta cannot be 0")
        return value

    @validates("balance_after")
    def validate_balance_after(self, key: str, value):
        if value is None or Decimal(str(value)) < 0:
            raise ValueError("balance_after cannot be negative")
        return value

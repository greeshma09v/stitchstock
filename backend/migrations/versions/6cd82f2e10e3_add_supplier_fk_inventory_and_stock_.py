"""add_supplier_fk_inventory_and_stock_transactions

Revision ID: 6cd82f2e10e3
Revises: fa92f405b509
Create Date: 2026-12-08 15:05:16.745990

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '6cd82f2e10e3'
down_revision: Union[str, Sequence[str], None] = 'fa92f405b509'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'inventory',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('variant_id', sa.Integer(), nullable=False),
        sa.Column('quantity_on_hand', sa.Numeric(precision=12, scale=3), server_default=sa.text('0.000'), nullable=False),
        sa.Column('min_stock_level', sa.Numeric(precision=12, scale=3), server_default=sa.text('0.000'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('quantity_on_hand >= 0', name='ck_inventory_non_negative_quantity'),
        sa.CheckConstraint('min_stock_level >= 0', name='ck_inventory_non_negative_min_stock'),
        sa.ForeignKeyConstraint(['variant_id'], ['product_variants.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_inventory_id'), 'inventory', ['id'], unique=False)
    op.create_index(op.f('ix_inventory_variant_id'), 'inventory', ['variant_id'], unique=True)

    op.create_table(
        'stock_transactions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('variant_id', sa.Integer(), nullable=False),
        sa.Column('supplier_id', sa.Integer(), nullable=True),
        sa.Column('transaction_type', sa.String(length=20), nullable=False),
        sa.Column('quantity_delta', sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column('balance_after', sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column('notes', sa.String(length=500), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("transaction_type IN ('IN', 'OUT', 'ADJUSTMENT')", name='ck_stock_transaction_type'),
        sa.CheckConstraint('quantity_delta <> 0', name='ck_stock_transaction_nonzero_delta'),
        sa.CheckConstraint('balance_after >= 0', name='ck_stock_transaction_non_negative_balance'),
        sa.ForeignKeyConstraint(['supplier_id'], ['suppliers.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['variant_id'], ['product_variants.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_stock_transactions_created_at'), 'stock_transactions', ['created_at'], unique=False)
    op.create_index(op.f('ix_stock_transactions_id'), 'stock_transactions', ['id'], unique=False)
    op.create_index(op.f('ix_stock_transactions_supplier_id'), 'stock_transactions', ['supplier_id'], unique=False)
    op.create_index(op.f('ix_stock_transactions_transaction_type'), 'stock_transactions', ['transaction_type'], unique=False)
    op.create_index(op.f('ix_stock_transactions_variant_id'), 'stock_transactions', ['variant_id'], unique=False)

    op.add_column('products', sa.Column('supplier_id', sa.Integer(), nullable=True))
    op.create_index(op.f('ix_products_supplier_id'), 'products', ['supplier_id'], unique=False)
    op.create_foreign_key(
        'fk_products_supplier_id_suppliers',
        'products',
        'suppliers',
        ['supplier_id'],
        ['id'],
        ondelete='SET NULL',
    )

    op.create_check_constraint(
        'ck_product_packaging_positive_quantity',
        'product_packaging',
        'quantity_in_base_unit > 0',
    )
    op.create_index(
        'uq_product_packaging_single_default_per_variant',
        'product_packaging',
        ['variant_id'],
        unique=True,
        postgresql_where=sa.text('is_default IS TRUE'),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(
        'uq_product_packaging_single_default_per_variant',
        table_name='product_packaging',
        postgresql_where=sa.text('is_default IS TRUE'),
    )
    op.drop_constraint(
        'ck_product_packaging_positive_quantity',
        'product_packaging',
        type_='check',
    )

    op.drop_constraint('fk_products_supplier_id_suppliers', 'products', type_='foreignkey')
    op.drop_index(op.f('ix_products_supplier_id'), table_name='products')
    op.drop_column('products', 'supplier_id')

    op.drop_index(op.f('ix_stock_transactions_variant_id'), table_name='stock_transactions')
    op.drop_index(op.f('ix_stock_transactions_transaction_type'), table_name='stock_transactions')
    op.drop_index(op.f('ix_stock_transactions_supplier_id'), table_name='stock_transactions')
    op.drop_index(op.f('ix_stock_transactions_id'), table_name='stock_transactions')
    op.drop_index(op.f('ix_stock_transactions_created_at'), table_name='stock_transactions')
    op.drop_table('stock_transactions')

    op.drop_index(op.f('ix_inventory_variant_id'), table_name='inventory')
    op.drop_index(op.f('ix_inventory_id'), table_name='inventory')
    op.drop_table('inventory')

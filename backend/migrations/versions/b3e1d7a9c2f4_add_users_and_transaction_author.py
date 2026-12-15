"""add users table and stock transaction author

Revision ID: b3e1d7a9c2f4
Revises: 6cd82f2e10e3
Create Date: 2026-12-15 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b3e1d7a9c2f4'
down_revision: Union[str, Sequence[str], None] = '6cd82f2e10e3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('username', sa.String(length=50), nullable=False),
        sa.Column('full_name', sa.String(length=150), nullable=True),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('role', sa.String(length=20), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('token_version', sa.Integer(), server_default='0', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.CheckConstraint("role IN ('owner', 'staff')", name='ck_users_role'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_users_id'), 'users', ['id'], unique=False)
    op.create_index(op.f('ix_users_username'), 'users', ['username'], unique=True)

    op.add_column(
        'stock_transactions',
        sa.Column('created_by_id', sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        'fk_stock_transactions_created_by_id_users',
        'stock_transactions',
        'users',
        ['created_by_id'],
        ['id'],
        ondelete='SET NULL',
    )
    op.create_index(
        op.f('ix_stock_transactions_created_by_id'),
        'stock_transactions',
        ['created_by_id'],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_stock_transactions_created_by_id'), table_name='stock_transactions')
    op.drop_constraint(
        'fk_stock_transactions_created_by_id_users',
        'stock_transactions',
        type_='foreignkey',
    )
    op.drop_column('stock_transactions', 'created_by_id')
    op.drop_index(op.f('ix_users_username'), table_name='users')
    op.drop_index(op.f('ix_users_id'), table_name='users')
    op.drop_table('users')

"""Enforce per-user active slot uniqueness.

Revision ID: 7d1e8c4a2f90
Revises: 248ab3b36e74
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "7d1e8c4a2f90"
down_revision: Union[str, Sequence[str], None] = "248ab3b36e74"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "uq_availability_slots_user_time_active",
        "availability_slots",
        ["user_id", "slot_time"],
        unique=True,
        postgresql_where=sa.text("status IN ('OPEN', 'MATCHED')"),
        sqlite_where=sa.text("status IN ('OPEN', 'MATCHED')"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_availability_slots_user_time_active",
        table_name="availability_slots",
    )

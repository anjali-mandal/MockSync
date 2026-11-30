"""add candidate profile and private resume metadata

Revision ID: 2a9f3c1d8b7e
Revises: 248ab3b36e74
Create Date: 2026-11-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "2a9f3c1d8b7e"
down_revision: Union[str, Sequence[str], None] = "248ab3b36e74"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("profile_headline", sa.String(length=140), nullable=True))
    op.add_column("users", sa.Column("professional_summary", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("work_experience", sa.JSON(), nullable=True))
    op.add_column("users", sa.Column("certifications", sa.JSON(), nullable=True))
    op.add_column("users", sa.Column("resume_storage_key", sa.String(length=32), nullable=True))
    op.add_column("users", sa.Column("resume_original_name", sa.String(length=160), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "resume_original_name")
    op.drop_column("users", "resume_storage_key")
    op.drop_column("users", "certifications")
    op.drop_column("users", "work_experience")
    op.drop_column("users", "professional_summary")
    op.drop_column("users", "profile_headline")

from datetime import datetime

from sqlalchemy import DateTime, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func
from app.db.session import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(150), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String, nullable=False)
    skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=True)
    experience_level: Mapped[str] = mapped_column(String(50), default="Fresher", nullable=True)
    profile_headline: Mapped[str | None] = mapped_column(String(140), nullable=True)
    professional_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    work_experience: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=True)
    certifications: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=True)
    resume_storage_key: Mapped[str | None] = mapped_column(String(32), nullable=True)
    resume_original_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    reliability_score: Mapped[int] = mapped_column(Integer, default=100, nullable=True)
    current_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=True)
    last_active_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=func.now())


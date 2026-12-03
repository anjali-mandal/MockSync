from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, text
from sqlalchemy.sql import func
from app.db.session import Base

class AvailabilitySlot(Base):
    __tablename__ = "availability_slots"
    __table_args__ = (
        Index(
            "uq_availability_slots_user_time_active",
            "user_id",
            "slot_time",
            unique=True,
            postgresql_where=text("status IN ('OPEN', 'MATCHED')"),
            sqlite_where=text("status IN ('OPEN', 'MATCHED')"),
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    slot_time = Column(DateTime(timezone=True), index=True, nullable=False)
    topic = Column(String(50), index=True, nullable=False)  # e.g., "Python", "SQL"
    status = Column(String(20), default="OPEN", index=True)  # OPEN, MATCHED, EXPIRED
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
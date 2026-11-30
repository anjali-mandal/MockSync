from sqlalchemy import Column, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.db.session import Base

class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    topic = Column(String(50), index=True, nullable=False)  # e.g., "Python", "SQL"
    difficulty = Column(String(20), default="Medium")       # Easy, Medium, Hard
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    expected_hints = Column(Text, nullable=False)           # Interviewer ke liye solution hints

    
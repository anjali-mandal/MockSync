from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional

class FeedbackCreate(BaseModel):
    tech_score: int = Field(..., ge=1, le=5, description="Technical rating from 1 to 5")
    communication_score: int = Field(..., ge=1, le=5, description="Communication rating from 1 to 5")
    comments: Optional[str] = None

class FeedbackResponse(BaseModel):
    id: int
    session_id: int
    reviewer_id: int
    reviewee_id: int
    tech_score: int
    communication_score: int
    comments: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True

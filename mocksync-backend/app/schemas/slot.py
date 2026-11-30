from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List

class SlotCreate(BaseModel):
    topic: str
    slot_time: datetime

class SlotResponse(BaseModel):
    id: int
    user_id: int
    topic: str
    slot_time: datetime
    status: str
    created_at: datetime

    class Config:
        from_attributes = True

class AvailablePeerSlot(BaseModel):
    slot_id: int
    topic: str
    slot_time: datetime
    peer_id: int
    peer_name: str
    experience_level: str
    skills: List[str]
    reliability_score: int
    current_streak: int

class BookingResult(BaseModel):
    message: str
    matched: bool
    slot: SlotResponse
    room_code: Optional[str] = None
    partner_name: Optional[str] = None
    session_id: Optional[int] = None

from pydantic import BaseModel
from datetime import datetime
from typing import List

class QuestionOut(BaseModel):
    id: int
    topic: str
    difficulty: str
    title: str
    description: str

    class Config:
        from_attributes = True

class SessionSummary(BaseModel):
    id: int
    room_code: str
    topic: str
    scheduled_time: datetime
    status: str
    partner_name: str
    partner_id: int

class SessionRoomDetail(BaseModel):
    id: int
    room_code: str
    topic: str
    scheduled_time: datetime
    status: str
    partner_name: str
    partner_id: int
    questions_to_ask: List[QuestionOut]

class ActiveCallNotification(BaseModel):
    room_code: str
    topic: str
    caller_name: str

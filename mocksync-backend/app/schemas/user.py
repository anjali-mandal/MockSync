from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime

class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    skills: List[str] = []
    experience_level: str = "Fresher"

class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    skills: List[str]
    experience_level: str
    reliability_score: int
    current_streak: int
    created_at: datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

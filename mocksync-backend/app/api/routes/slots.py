from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.session import get_db
from app.models.user import User
from app.models.slot import AvailabilitySlot
from app.schemas.slot import SlotCreate, SlotResponse, BookingResult, AvailablePeerSlot
from app.api.deps import get_current_user
from app.services.ai_questions import QuestionGenerationError
from app.services.matchmaking import (
    create_slot_and_match,
    get_available_peer_slots,
    match_with_selected_slot
)

router = APIRouter(prefix="/slots", tags=["Availability & Matchmaking"])

@router.post("", response_model=BookingResult, status_code=status.HTTP_201_CREATED)
def book_slot(
    slot_in: SlotCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        return create_slot_and_match(
            db=db,
            current_user=current_user,
            topic=slot_in.topic,
            slot_time=slot_in.slot_time
        )
    except QuestionGenerationError as error:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/available", response_model=List[AvailablePeerSlot])
def browse_available_peers(
    topic: Optional[str] = Query(None, description="Filter by topic e.g. Python, SQL"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return get_available_peer_slots(db=db, current_user=current_user, topic=topic)

@router.post("/book-with/{slot_id}", response_model=BookingResult, status_code=status.HTTP_201_CREATED)
def choose_and_book_peer(
    slot_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        return match_with_selected_slot(db=db, current_user=current_user, target_slot_id=slot_id)
    except QuestionGenerationError as error:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/my", response_model=List[SlotResponse])
def get_my_slots(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return (
        db.query(AvailabilitySlot)
        .filter(AvailabilitySlot.user_id == current_user.id)
        .order_by(AvailabilitySlot.slot_time.asc())
        .all()
    )

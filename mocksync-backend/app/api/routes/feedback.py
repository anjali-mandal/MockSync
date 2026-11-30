from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.db.session import get_db
from app.models.user import User
from app.models.feedback import FeedbackScorecard
from app.schemas.feedback import FeedbackCreate, FeedbackResponse
from app.api.deps import get_current_user
from app.services.feedback_service import submit_peer_feedback, report_partner_no_show

router = APIRouter(prefix="/feedback", tags=["Feedback, Reliability & Streaks"])

@router.post("/{room_code}", response_model=FeedbackResponse, status_code=status.HTTP_201_CREATED)
def give_feedback(
    room_code: str,
    feedback_in: FeedbackCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        return submit_peer_feedback(
            db=db,
            room_code=room_code,
            reviewer=current_user,
            tech_score=feedback_in.tech_score,
            communication_score=feedback_in.communication_score,
            comments=feedback_in.comments
        )
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/received", response_model=List[FeedbackResponse])
def get_received_feedbacks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return (
        db.query(FeedbackScorecard)
        .filter(FeedbackScorecard.reviewee_id == current_user.id)
        .order_by(FeedbackScorecard.created_at.desc())
        .all()
    )

@router.post("/{room_code}/no-show")
def mark_no_show(
    room_code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        return report_partner_no_show(db=db, room_code=room_code, reporter=current_user)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

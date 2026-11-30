from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import List
from app.db.session import get_db
from app.models.user import User
from app.models.session import InterviewSession
from app.models.question import Question
from app.schemas.session import ActiveCallNotification, SessionSummary, SessionRoomDetail
from app.api.deps import get_current_user
from app.services.ai_questions import (
    QUESTIONS_PER_CANDIDATE,
    QuestionGenerationError,
    contains_legacy_seed_questions,
    get_interview_questions_for_pair,
)
from app.services.ws_manager import manager

router = APIRouter(prefix="/sessions", tags=["Interview Sessions & Room"])

@router.get("/my", response_model=List[SessionSummary])
def get_my_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    sessions = (
        db.query(InterviewSession)
        .filter(
            or_(
                InterviewSession.user_a_id == current_user.id,
                InterviewSession.user_b_id == current_user.id
            )
        )
        .order_by(InterviewSession.scheduled_time.asc())
        .all()
    )

    result = []
    for s in sessions:
        partner_id = s.user_b_id if s.user_a_id == current_user.id else s.user_a_id
        partner = db.query(User).filter(User.id == partner_id).first()
        result.append({
            "id": s.id,
            "room_code": s.room_code,
            "topic": s.topic,
            "scheduled_time": s.scheduled_time,
            "status": s.status,
            "partner_id": partner_id,
            "partner_name": partner.full_name if partner else "Peer"
        })
    return result

@router.get("/active-calls", response_model=List[ActiveCallNotification])
def get_active_calls(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    sessions = (
        db.query(InterviewSession)
        .filter(
            or_(
                InterviewSession.user_a_id == current_user.id,
                InterviewSession.user_b_id == current_user.id
            )
        )
        .all()
    )

    active_calls = []
    for session in sessions:
        call = manager.get_active_call(session.room_code)
        if call and call["caller_id"] != current_user.id:
            active_calls.append({
                "room_code": session.room_code,
                "topic": session.topic,
                "caller_name": call["caller_name"]
            })
    return active_calls

@router.get("/{room_code}", response_model=SessionRoomDetail)
def get_room_details(
    room_code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    session = db.query(InterviewSession).filter(InterviewSession.room_code == room_code.upper()).first()
    if not session:
        raise HTTPException(status_code=404, detail="Interview room not found")

    if current_user.id not in [session.user_a_id, session.user_b_id]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Aap is room ke participant nahi hain")

    if current_user.id == session.user_a_id:
        partner_id = session.user_b_id
        assigned_q_ids = session.user_a_questions or []
    else:
        partner_id = session.user_a_id
        assigned_q_ids = session.user_b_questions or []

    partner = db.query(User).filter(User.id == partner_id).first()
    questions = db.query(Question).filter(Question.id.in_(assigned_q_ids)).all() if assigned_q_ids else []
    all_assigned_q_ids = list(dict.fromkeys(
        (session.user_a_questions or []) + (session.user_b_questions or [])
    ))
    all_session_questions = (
        db.query(Question).filter(Question.id.in_(all_assigned_q_ids)).all()
        if all_assigned_q_ids else []
    )

    terminal_statuses = {"COMPLETED", "NO_SHOW", "CANCELLED", "CANCELED"}
    if (
        str(session.status or "").upper() not in terminal_statuses
        and (
            contains_legacy_seed_questions(all_session_questions)
            or len(session.user_a_questions or []) < QUESTIONS_PER_CANDIDATE
            or len(session.user_b_questions or []) < QUESTIONS_PER_CANDIDATE
            or len(all_session_questions) < QUESTIONS_PER_CANDIDATE * 2
        )
    ):
        user_a = db.query(User).filter(User.id == session.user_a_id).first()
        user_b = db.query(User).filter(User.id == session.user_b_id).first()
        if not user_a or not user_b:
            raise HTTPException(status_code=404, detail="Interview participant not found.")
        try:
            user_a_questions, user_b_questions = get_interview_questions_for_pair(
                db=db,
                topic=session.topic,
                user_a=user_a,
                user_b=user_b,
            )
            session.user_a_questions = user_a_questions
            session.user_b_questions = user_b_questions
            db.commit()
        except QuestionGenerationError as error:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(error),
            ) from error

        assigned_q_ids = (
            session.user_a_questions if current_user.id == session.user_a_id
            else session.user_b_questions
        ) or []
        questions = db.query(Question).filter(Question.id.in_(assigned_q_ids)).all()

    return {
        "id": session.id,
        "room_code": session.room_code,
        "topic": session.topic,
        "scheduled_time": session.scheduled_time,
        "status": session.status,
        "partner_id": partner_id,
        "partner_name": partner.full_name if partner else "Peer",
        "questions_to_ask": questions
    }

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from app.db.session import get_db
from app.models.user import User
from app.models.session import InterviewSession
from app.models.feedback import FeedbackScorecard
from app.api.deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard & Leaderboard"])

@router.get("/stats")
def get_user_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    completed_count = db.query(InterviewSession).filter(
        or_(
            InterviewSession.user_a_id == current_user.id,
            InterviewSession.user_b_id == current_user.id
        ),
        InterviewSession.status == "COMPLETED"
    ).count()

    upcoming_count = db.query(InterviewSession).filter(
        or_(
            InterviewSession.user_a_id == current_user.id,
            InterviewSession.user_b_id == current_user.id
        ),
        InterviewSession.status == "SCHEDULED"
    ).count()

    avg_scores = db.query(
        func.avg(FeedbackScorecard.tech_score).label("avg_tech"),
        func.avg(FeedbackScorecard.communication_score).label("avg_comm")
    ).filter(FeedbackScorecard.reviewee_id == current_user.id).first()

    avg_tech = round(float(avg_scores.avg_tech), 2) if avg_scores and avg_scores.avg_tech else 0.0
    avg_comm = round(float(avg_scores.avg_comm), 2) if avg_scores and avg_scores.avg_comm else 0.0

    return {
        "user_name": current_user.full_name,
        "reliability_score": current_user.reliability_score,
        "current_streak": current_user.current_streak,
        "completed_interviews": completed_count,
        "upcoming_interviews": upcoming_count,
        "average_tech_score": avg_tech,
        "average_communication_score": avg_comm
    }

@router.get("/leaderboard")
def get_leaderboard(db: Session = Depends(get_db)):
    top_users = (
        db.query(User)
        .order_by(User.current_streak.desc(), User.reliability_score.desc())
        .limit(10)
        .all()
    )

    return [
        {
            "rank": idx + 1,
            "full_name": u.full_name,
            "experience_level": u.experience_level,
            "current_streak": u.current_streak,
            "reliability_score": u.reliability_score,
            "skills": u.skills
        }
        for idx, u in enumerate(top_users)
    ]

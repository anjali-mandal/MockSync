from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.session import InterviewSession
from app.models.feedback import FeedbackScorecard
from app.models.user import User

def _update_user_streak_and_reliability(user: User):
    """Interview complete karne par streak aur reliability score update karta hai."""
    now = datetime.now(timezone.utc)
    today = now.date()

    if user.last_active_date:
        last_date = user.last_active_date.date()
        days_diff = (today - last_date).days
        if days_diff == 1:
            user.current_streak += 1
        elif days_diff > 1:
            user.current_streak = 1
        # Agar days_diff == 0 (aaj pehle hi ek interview kar chuka hai), toh streak same rahegi
    else:
        user.current_streak = 1

    user.last_active_date = now
    # Honest participation par +2 reliability bonus (max 100)
    user.reliability_score = min(100, (user.reliability_score or 100) + 2)

def submit_peer_feedback(
    db: Session,
    room_code: str,
    reviewer: User,
    tech_score: int,
    communication_score: int,
    comments: str | None
) -> FeedbackScorecard:
    session = db.query(InterviewSession).filter(InterviewSession.room_code == room_code.upper()).first()
    if not session:
        raise LookupError("Interview room not found")

    if reviewer.id not in [session.user_a_id, session.user_b_id]:
        raise PermissionError("Aap is interview session ke participant nahi hain")

    if session.status == "NO_SHOW":
        raise ValueError("Is session ko NO_SHOW mark kiya ja chuka hai")

    # Check karein ki reviewer ne pehle se feedback toh nahi diya
    already_submitted = db.query(FeedbackScorecard).filter(
        FeedbackScorecard.session_id == session.id,
        FeedbackScorecard.reviewer_id == reviewer.id
    ).first()
    if already_submitted:
        raise ValueError("Aap is interview ke liye pehle hi feedback submit kar chuke hain!")

    # Partner (reviewee) ki ID nikalein
    reviewee_id = session.user_b_id if session.user_a_id == reviewer.id else session.user_a_id

    feedback = FeedbackScorecard(
        session_id=session.id,
        reviewer_id=reviewer.id,
        reviewee_id=reviewee_id,
        tech_score=tech_score,
        communication_score=communication_score,
        comments=comments
    )
    db.add(feedback)
    db.flush()

    # Reviewer ki streak aur reliability score badhayein
    _update_user_streak_and_reliability(reviewer)

    # Check karein ki kya ab dono peers ka feedback aa gaya hai
    total_feedbacks = db.query(FeedbackScorecard).filter(
        FeedbackScorecard.session_id == session.id
    ).count()

    if total_feedbacks >= 2:
        session.status = "COMPLETED"

    db.commit()
    db.refresh(feedback)
    return feedback

def report_partner_no_show(db: Session, room_code: str, reporter: User):
    session = db.query(InterviewSession).filter(InterviewSession.room_code == room_code.upper()).first()
    if not session:
        raise LookupError("Interview room not found")

    if reporter.id not in [session.user_a_id, session.user_b_id]:
        raise PermissionError("Aap is interview session ke participant nahi hain")

    if session.status != "SCHEDULED":
        raise ValueError(f"Session already '{session.status}' hai, ab No-Show report nahi ho sakta.")

    absent_user_id = session.user_b_id if session.user_a_id == reporter.id else session.user_a_id
    absent_user = db.query(User).filter(User.id == absent_user_id).first()

    if absent_user:
        # Absent user ka reliability score -15 kam karein (minimum 0)
        absent_user.reliability_score = max(0, (absent_user.reliability_score or 100) - 15)

    session.status = "NO_SHOW"
    db.commit()
    return {
        "message": f"No-show report record ho gaya hai. {absent_user.full_name if absent_user else 'Partner'} ke reliability score mein -15 penalty lagayi gayi hai.",
        "session_status": session.status
    }

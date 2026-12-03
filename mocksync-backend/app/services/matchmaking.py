import uuid
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.models.slot import AvailabilitySlot
from app.models.session import InterviewSession
from app.models.user import User
from app.services.ai_questions import get_interview_questions_for_pair


def _flush_slot(db: Session, slot: AvailabilitySlot) -> None:
    db.add(slot)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing_slot = db.query(AvailabilitySlot).filter(
            AvailabilitySlot.user_id == slot.user_id,
            AvailabilitySlot.slot_time == slot.slot_time,
            AvailabilitySlot.status.in_(["OPEN", "MATCHED"]),
        ).first()
        if existing_slot:
            raise ValueError("Aapne is time par pehle se ek slot book kar rakha hai!")
        raise


def create_slot_and_match(db: Session, current_user: User, topic: str, slot_time):
    existing_own_slot = db.query(AvailabilitySlot).filter(
        AvailabilitySlot.user_id == current_user.id,
        AvailabilitySlot.slot_time == slot_time,
        AvailabilitySlot.status.in_(["OPEN", "MATCHED"])
    ).first()

    if existing_own_slot:
        raise ValueError("Aapne is time par pehle se ek slot book kar rakha hai!")

    new_slot = AvailabilitySlot(
        user_id=current_user.id,
        topic=topic.strip(),
        slot_time=slot_time,
        status="OPEN"
    )
    _flush_slot(db, new_slot)

    matching_slot = (
        db.query(AvailabilitySlot)
        .filter(
            AvailabilitySlot.topic.ilike(topic.strip()),
            AvailabilitySlot.slot_time == slot_time,
            AvailabilitySlot.status == "OPEN",
            AvailabilitySlot.user_id != current_user.id
        )
        .order_by(AvailabilitySlot.created_at.asc())
        .with_for_update()
        .first()
    )

    if not matching_slot:
        db.commit()
        db.refresh(new_slot)
        return {
            "message": "Slot book ho gaya hai! Partner milte hi interview schedule ho jayega.",
            "matched": False,
            "slot": new_slot,
            "room_code": None,
            "partner_name": None,
            "session_id": None
        }

    matching_slot.status = "MATCHED"
    new_slot.status = "MATCHED"

    partner = db.query(User).filter(User.id == matching_slot.user_id).first()
    partner_name = partner.full_name if partner else "Peer"

    user_a_qs, user_b_qs = get_interview_questions_for_pair(
        db=db,
        topic=topic.strip(),
        user_a=partner,
        user_b=current_user,
    )

    room_code = f"MS-{uuid.uuid4().hex[:6].upper()}"

    new_session = InterviewSession(
        room_code=room_code,
        user_a_id=matching_slot.user_id,
        user_b_id=current_user.id,
        scheduled_time=slot_time,
        topic=topic.strip(),
        user_a_questions=user_a_qs,
        user_b_questions=user_b_qs,
        status="SCHEDULED"
    )
    db.add(new_session)
    db.commit()
    db.refresh(new_slot)
    db.refresh(new_session)

    return {
        "message": f"Match mil gaya! Aapka interview {partner_name} ke saath schedule ho gaya hai.",
        "matched": True,
        "slot": new_slot,
        "room_code": room_code,
        "partner_name": partner_name,
        "session_id": new_session.id
    }


def get_available_peer_slots(db: Session, current_user: User, topic: str | None = None):
    """Dusre users ke saare OPEN slots dikhata hai (peer profile details ke saath)."""
    query = (
        db.query(AvailabilitySlot, User)
        .join(User, AvailabilitySlot.user_id == User.id)
        .filter(
            AvailabilitySlot.status == "OPEN",
            AvailabilitySlot.user_id != current_user.id
        )
    )

    if topic:
        query = query.filter(AvailabilitySlot.topic.ilike(topic.strip()))

    # High reliability score aur pehle post karne wale peers ko upar dikhayein
    results = query.order_by(User.reliability_score.desc(), AvailabilitySlot.slot_time.asc()).all()

    return [
        {
            "slot_id": slot.id,
            "topic": slot.topic,
            "slot_time": slot.slot_time,
            "peer_id": peer.id,
            "peer_name": peer.full_name,
            "experience_level": peer.experience_level,
            "skills": peer.skills or [],
            "reliability_score": peer.reliability_score,
            "current_streak": peer.current_streak,
        }
        for slot, peer in results
    ]

def match_with_selected_slot(db: Session, current_user: User, target_slot_id: int):
    """Jab user khud list mein se kisi peer ka slot choose karke match karta hai."""
    target_slot = (
        db.query(AvailabilitySlot)
        .filter(AvailabilitySlot.id == target_slot_id)
        .with_for_update()  # Concurrency lock taaki 2 log ek hi peer ko ek saath na book kar lein
        .first()
    )

    if not target_slot:
        raise LookupError("Slot nahi mila!")
    if target_slot.status != "OPEN":
        raise ValueError("Yeh slot abhi kisi aur ke saath match ho chuka hai!")
    if target_slot.user_id == current_user.id:
        raise ValueError("Aap apne hi slot ke saath match nahi kar sakte!")

    # Check karein ki current user ka same time par pehle se koi slot toh nahi
    existing_own = db.query(AvailabilitySlot).filter(
        AvailabilitySlot.user_id == current_user.id,
        AvailabilitySlot.slot_time == target_slot.slot_time,
        AvailabilitySlot.status.in_(["OPEN", "MATCHED"])
    ).first()
    if existing_own:
        raise ValueError("Is time par aapka pehle se ek slot scheduled hai!")

    # Current user ke liye matching slot record banayein aur dono ko MATCHED mark karein
    my_slot = AvailabilitySlot(
        user_id=current_user.id,
        topic=target_slot.topic,
        slot_time=target_slot.slot_time,
        status="MATCHED"
    )
    target_slot.status = "MATCHED"
    _flush_slot(db, my_slot)

    partner = db.query(User).filter(User.id == target_slot.user_id).first()
    partner_name = partner.full_name if partner else "Peer"

    # AI se fresh interview questions generate karein
    user_a_qs, user_b_qs = get_interview_questions_for_pair(
        db=db,
        topic=str(target_slot.topic),
        user_a=partner,
        user_b=current_user,
    )

    room_code = f"MS-{uuid.uuid4().hex[:6].upper()}"

    new_session = InterviewSession(
        room_code=room_code,
        user_a_id=target_slot.user_id,
        user_b_id=current_user.id,
        scheduled_time=target_slot.slot_time,
        topic=target_slot.topic,
        user_a_questions=user_a_qs,
        user_b_questions=user_b_qs,
        status="SCHEDULED"
    )
    db.add(new_session)
    db.commit()
    db.refresh(my_slot)
    db.refresh(new_session)

    return {
        "message": f"Selected peer {partner_name} ke saath aapka interview schedule ho gaya hai!",
        "matched": True,
        "slot": my_slot,
        "room_code": room_code,
        "partner_name": partner_name,
        "session_id": new_session.id
    }

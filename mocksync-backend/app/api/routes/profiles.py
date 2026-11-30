import logging
import re
import uuid
from pathlib import Path, PurePosixPath

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.session import InterviewSession
from app.models.user import User
from app.schemas.profile import PartnerProfileResponse, ProfileResponse, ProfileUpdate

router = APIRouter(prefix="/profiles", tags=["User profiles"])
logger = logging.getLogger(__name__)
MAX_RESUME_SIZE = 5 * 1024 * 1024
RESUME_DIRECTORY = Path(__file__).resolve().parents[3] / "private_uploads" / "resumes"


def _profile_response(user: User) -> dict:
    return {
        "full_name": user.full_name,
        "headline": user.profile_headline or "",
        "professional_summary": user.professional_summary or "",
        "experience_level": user.experience_level or "Fresher",
        "skills": user.skills or [],
        "work_experience": user.work_experience or [],
        "certifications": user.certifications or [],
        "resume_name": user.resume_original_name if user.resume_storage_key else None,
    }


def _partner_for_room(room_code: str, current_user: User, db: Session) -> User:
    session = (
        db.query(InterviewSession)
        .filter(InterviewSession.room_code == room_code.upper())
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview room not found.")
    if str(session.status or "").upper() in {"COMPLETED", "NO_SHOW", "CANCELLED", "CANCELED"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This interview room is no longer active.")
    if current_user.id == session.user_a_id:
        partner_id = session.user_b_id
    elif current_user.id == session.user_b_id:
        partner_id = session.user_a_id
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not a participant in this room.")

    partner = db.query(User).filter(User.id == partner_id).first()
    if not partner:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview partner not found.")
    return partner


def _resume_path(user: User) -> Path:
    storage_key = user.resume_storage_key or ""
    if not re.fullmatch(r"[a-f0-9]{32}", storage_key):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    return RESUME_DIRECTORY / f"{user.id}-{storage_key}.pdf"


@router.get("/me", response_model=ProfileResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    return _profile_response(current_user)


@router.put("/me", response_model=ProfileResponse)
def update_my_profile(
    profile: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.profile_headline = profile.headline.strip()
    current_user.professional_summary = profile.professional_summary.strip()
    current_user.experience_level = profile.experience_level.strip() or "Fresher"
    current_user.skills = profile.skills
    current_user.work_experience = [item.model_dump() for item in profile.work_experience]
    current_user.certifications = [item.model_dump() for item in profile.certifications]
    db.commit()
    db.refresh(current_user)
    return _profile_response(current_user)


@router.post("/me/resume", response_model=ProfileResponse)
async def upload_my_resume(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    filename = PurePosixPath((file.filename or "resume.pdf").replace("\\", "/")).name
    filename = re.sub(r'[\r\n"]', "_", filename)[:160] or "resume.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Upload a PDF resume.")

    content = await file.read(MAX_RESUME_SIZE + 1)
    if len(content) > MAX_RESUME_SIZE:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Resume must be 5 MB or smaller.")
    if b"%PDF-" not in content[:1024]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The uploaded file is not a valid PDF.")

    storage_key = uuid.uuid4().hex
    new_path = RESUME_DIRECTORY / f"{current_user.id}-{storage_key}.pdf"
    try:
        RESUME_DIRECTORY.mkdir(parents=True, exist_ok=True)
        new_path.write_bytes(content)
    except OSError as error:
        logger.exception("Could not save resume for user %s", current_user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not save the resume.") from error

    old_key = current_user.resume_storage_key
    current_user.resume_storage_key = storage_key
    current_user.resume_original_name = filename
    try:
        db.commit()
        db.refresh(current_user)
    except SQLAlchemyError as error:
        db.rollback()
        try:
            new_path.unlink(missing_ok=True)
        except OSError:
            logger.exception("Could not clean up an uncommitted resume for user %s", current_user.id)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not save the resume.") from error

    if old_key and re.fullmatch(r"[a-f0-9]{32}", old_key):
        try:
            (RESUME_DIRECTORY / f"{current_user.id}-{old_key}.pdf").unlink(missing_ok=True)
        except OSError:
            logger.exception("Could not remove the replaced resume for user %s", current_user.id)

    return _profile_response(current_user)


@router.delete("/me/resume", response_model=ProfileResponse)
def delete_my_resume(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    old_key = current_user.resume_storage_key
    current_user.resume_storage_key = None
    current_user.resume_original_name = None
    db.commit()
    db.refresh(current_user)

    if old_key and re.fullmatch(r"[a-f0-9]{32}", old_key):
        try:
            (RESUME_DIRECTORY / f"{current_user.id}-{old_key}.pdf").unlink(missing_ok=True)
        except OSError:
            logger.exception("Could not remove the deleted resume for user %s", current_user.id)

    return _profile_response(current_user)


@router.get("/room/{room_code}/partner", response_model=PartnerProfileResponse)
def get_room_partner_profile(
    room_code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    partner = _partner_for_room(room_code, current_user, db)
    return _profile_response(partner)


@router.get("/room/{room_code}/resume")
def download_room_partner_resume(
    room_code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    partner = _partner_for_room(room_code, current_user, db)
    resume_path = _resume_path(partner)
    if not resume_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    return FileResponse(
        path=resume_path,
        media_type="application/pdf",
        filename=partner.resume_original_name or "resume.pdf",
    )

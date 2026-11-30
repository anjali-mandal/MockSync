from pydantic import BaseModel, Field, field_validator


class ExperienceItem(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    company: str = Field(min_length=1, max_length=120)
    start_date: str = Field(default="", max_length=40)
    end_date: str = Field(default="", max_length=40)
    description: str = Field(default="", max_length=1200)


class CertificationItem(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    issuer: str = Field(default="", max_length=120)
    issue_date: str = Field(default="", max_length=40)
    credential_url: str = Field(default="", max_length=500)


class ProfileUpdate(BaseModel):
    headline: str = Field(default="", max_length=140)
    professional_summary: str = Field(default="", max_length=2000)
    experience_level: str = Field(default="Fresher", max_length=50)
    skills: list[str] = Field(default_factory=list, max_length=30)
    work_experience: list[ExperienceItem] = Field(default_factory=list, max_length=20)
    certifications: list[CertificationItem] = Field(default_factory=list, max_length=20)

    @field_validator("skills")
    @classmethod
    def normalize_skills(cls, skills: list[str]) -> list[str]:
        normalized = list(dict.fromkeys(skill.strip() for skill in skills if skill.strip()))
        if any(len(skill) > 40 for skill in normalized):
            raise ValueError("Each skill must be 40 characters or fewer.")
        return normalized


class ProfileResponse(BaseModel):
    full_name: str
    headline: str
    professional_summary: str
    experience_level: str
    skills: list[str]
    work_experience: list[ExperienceItem]
    certifications: list[CertificationItem]
    resume_name: str | None


class PartnerProfileResponse(ProfileResponse):
    pass

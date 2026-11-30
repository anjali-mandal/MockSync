import json
import logging
import re
from typing import Literal

from google import genai
from google.genai.errors import APIError
from google.genai import types
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.question import Question
from app.models.user import User

logger = logging.getLogger(__name__)
QUESTIONS_PER_CANDIDATE = 15

SAFE_SKILLS = {
    "python": "Python",
    "java": "Java",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "c++": "C++",
    "c#": "C#",
    "go": "Go",
    "golang": "Go",
    "rust": "Rust",
    "php": "PHP",
    "ruby": "Ruby",
    "swift": "Swift",
    "kotlin": "Kotlin",
    "sql": "SQL",
    "html": "HTML",
    "css": "CSS",
    "react": "React",
    "react.js": "React",
    "angular": "Angular",
    "vue": "Vue",
    "node": "Node.js",
    "node.js": "Node.js",
    "express": "Express",
    "django": "Django",
    "flask": "Flask",
    "fastapi": "FastAPI",
    "spring": "Spring",
    ".net": ".NET",
    "asp.net": ".NET",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "redis": "Redis",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "aws": "AWS",
    "azure": "Azure",
    "gcp": "Google Cloud",
    "google cloud": "Google Cloud",
    "git": "Git",
    "linux": "Linux",
    "graphql": "GraphQL",
    "rest": "REST APIs",
    "rest api": "REST APIs",
    "rest apis": "REST APIs",
    "machine learning": "Machine Learning",
    "tensorflow": "TensorFlow",
    "pytorch": "PyTorch",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "scikit-learn": "scikit-learn",
    "data structures": "Data Structures & Algorithms",
    "data structures and algorithms": "Data Structures & Algorithms",
}
LEGACY_SEED_QUESTION_TITLES = {
    "Difference between List and Tuple in Python",
    "How do Decorators work in Python?",
    "What is the GIL (Global Interpreter Lock)?",
    "Generators vs Iterators & Memory Efficiency",
    "INNER JOIN vs LEFT JOIN",
    "WHERE vs HAVING Clause",
}


class GeneratedQuestion(BaseModel):
    difficulty: Literal["Easy", "Medium", "Hard"]
    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=10)


class CandidateQuestionSets(BaseModel):
    candidate_a: list[GeneratedQuestion]
    candidate_b: list[GeneratedQuestion]


class QuestionGenerationError(RuntimeError):
    pass


def contains_legacy_seed_questions(questions: list[Question]) -> bool:
    return any(question.title in LEGACY_SEED_QUESTION_TITLES for question in questions)


def _safe_profile_context(user: User | None) -> dict:
    safe_skills = []
    skills = user.skills if user and isinstance(user.skills, list) else []
    for skill in skills:
        normalized = str(skill).strip().lower()
        safe_skill = SAFE_SKILLS.get(normalized)
        if safe_skill and safe_skill not in safe_skills:
            safe_skills.append(safe_skill)

    profile_text = []
    if user:
        profile_text.append(user.professional_summary or "")
        for item in user.work_experience or []:
            if isinstance(item, dict):
                profile_text.extend((item.get("title", ""), item.get("description", "")))
        for item in user.certifications or []:
            if isinstance(item, dict):
                profile_text.append(item.get("name", ""))

    searchable_profile = " ".join(map(str, profile_text)).lower()
    for skill_name, safe_skill in SAFE_SKILLS.items():
        if skill_name in {"go", "rest"}:
            continue
        pattern = rf"(?<![a-z0-9]){re.escape(skill_name)}(?![a-z0-9])"
        if re.search(pattern, searchable_profile) and safe_skill not in safe_skills:
            safe_skills.append(safe_skill)

    level = str(user.experience_level or "").strip() if user else ""
    if level not in {"Fresher", "Junior", "Mid-Level", "Senior"}:
        level = "Not specified"

    return {"skills": safe_skills[:20], "experience_level": level}


def _store_questions(db: Session, topic: str, questions: list[GeneratedQuestion]) -> list[int]:
    question_ids = []
    for question in questions[:QUESTIONS_PER_CANDIDATE]:
        db_question = Question(
            topic=topic,
            difficulty=question.difficulty,
            title=question.title,
            description=question.description,
            expected_hints="",
        )
        db.add(db_question)
        db.flush()
        question_ids.append(db_question.id)
    return question_ids


def get_interview_questions_for_pair(
    db: Session,
    topic: str,
    user_a: User | None,
    user_b: User,
) -> tuple[list[int], list[int]]:
    api_key = settings.GEMINI_API_KEY.strip() if settings.GEMINI_API_KEY else ""
    if not api_key:
        raise QuestionGenerationError("AI question generation is not configured.")

    profile_context = {
        "candidate_a": _safe_profile_context(user_a),
        "candidate_b": _safe_profile_context(user_b),
    }
    prompt = (
        f"Create exactly {QUESTIONS_PER_CANDIDATE} original technical interview questions about "
        f"'{topic.strip()[:50]}' for each "
        "anonymous candidate profile in the JSON data below. The questions in candidate_a must "
        "be based only on candidate_a's listed skills and experience level; candidate_b questions "
        "must be based only on candidate_b's. The two sets must be meaningfully different: do not "
        "repeat any question within a set or repeat/paraphrase any question between sets. Return "
        f"exactly {QUESTIONS_PER_CANDIDATE} questions in each list. "
        "Include only a difficulty, concise question title, and question text. Do not include an "
        "answer, solution, explanation, or hint. Do not invent personal details or ask for "
        "identifying information. The JSON contains only allow-listed skill names and broad levels.\n"
        f"{json.dumps(profile_context)}"
    )

    client = genai.Client(api_key=api_key)
    last_error: Exception | None = None
    for model_name in ("gemini-3.8-flash", "gemini-3.8-flash-lite"):
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=CandidateQuestionSets,
                    temperature=0.7,
                    max_output_tokens=4096,
                ),
            )
            if not response.text:
                raise ValueError("Gemini returned an empty response.")

            generated = CandidateQuestionSets.model_validate_json(response.text)
            if (
                len(generated.candidate_a) != QUESTIONS_PER_CANDIDATE
                or len(generated.candidate_b) != QUESTIONS_PER_CANDIDATE
            ):
                raise ValueError("Gemini did not return 15 questions per candidate.")

            candidate_a_titles = {question.title.strip().casefold() for question in generated.candidate_a}
            candidate_b_titles = {question.title.strip().casefold() for question in generated.candidate_b}
            legacy_titles = {title.casefold() for title in LEGACY_SEED_QUESTION_TITLES}
            if (
                len(candidate_a_titles) != QUESTIONS_PER_CANDIDATE
                or len(candidate_b_titles) != QUESTIONS_PER_CANDIDATE
                or candidate_a_titles.intersection(candidate_b_titles)
                or candidate_a_titles.union(candidate_b_titles).intersection(legacy_titles)
            ):
                raise ValueError("Gemini returned duplicate or legacy seed questions.")

            # User A interviews candidate B; user B interviews candidate A.
            user_a_question_ids = _store_questions(db, topic, generated.candidate_b)
            user_b_question_ids = _store_questions(db, topic, generated.candidate_a)
            return user_a_question_ids, user_b_question_ids
        except (APIError, ValidationError, ValueError, TypeError) as error:
            last_error = error
            if isinstance(error, APIError):
                logger.warning(
                    "Gemini question generation failed for %s with HTTP %s.",
                    model_name,
                    error.code,
                )
            else:
                logger.warning(
                    "Gemini returned invalid question data for %s (%s).",
                    model_name,
                    type(error).__name__,
                )

    raise QuestionGenerationError(
        "AI question suggestions are temporarily unavailable. Please try again later."
    ) from last_error

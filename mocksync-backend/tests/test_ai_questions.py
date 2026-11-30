import json
import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import cast
from unittest.mock import patch

from fastapi import HTTPException
from google.genai.errors import APIError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.orm import sessionmaker

from app.api.routes.slots import book_slot
from app.api.routes import sessions as session_routes
from app.db.session import Base
from app.models.question import Question
from app.models.session import InterviewSession
from app.models.user import User
from app.schemas.session import SessionRoomDetail
from app.schemas.slot import SlotCreate
from app.services import ai_questions


class FakeDB:
    def __init__(self):
        self.questions = []
        self.rollback_count = 0

    def add(self, question):
        self.questions.append(question)

    def flush(self):
        self.questions[-1].id = len(self.questions)

    def rollback(self):
        self.rollback_count += 1


def question(title):
    return {
        "difficulty": "Medium",
        "title": title,
        "description": f"Explain how {title.lower()} works in a production application.",
    }


class AIQuestionsTests(unittest.TestCase):
    def setUp(self):
        self.user_a = User(
            full_name="Private Candidate A",
            email="candidate-a@example.test",
            hashed_password="not-a-real-password",
            skills=["Python", "candidate-a@example.test"],
            experience_level="Mid-Level",
            professional_summary="Built REST APIs with FastAPI and PostgreSQL.",
            work_experience=[{
                "title": "Backend Engineer",
                "company": "Private Company",
                "description": "Used Python and Docker.",
            }],
            certifications=[{"name": "AWS Cloud Practitioner"}],
        )
        self.user_b = User(
            full_name="Private Candidate B",
            email="candidate-b@example.test",
            hashed_password="not-a-real-password",
            skills=["React"],
            experience_level="Junior",
            work_experience=[{
                "title": "Frontend Developer",
                "company": "Another Private Company",
                "description": "Built interfaces with TypeScript.",
            }],
        )

    @patch.object(ai_questions.settings, "GEMINI_API_KEY", "configured-test-key")
    @patch.object(ai_questions.genai, "Client")
    def test_questions_are_tailored_anonymously_and_assigned_to_the_opposite_candidate(
        self,
        client_class,
    ):
        response_data = {
            "candidate_a": [
                question(f"Python candidate A question {index}") for index in range(1, 16)
            ],
            "candidate_b": [
                question(f"React candidate B question {index}") for index in range(1, 16)
            ],
        }
        client = client_class.return_value
        client.models.generate_content.return_value = SimpleNamespace(text=json.dumps(response_data))
        fake_db = FakeDB()

        user_a_questions, user_b_questions = ai_questions.get_interview_questions_for_pair(
            db=cast(Session, fake_db),
            topic="Python",
            user_a=self.user_a,
            user_b=self.user_b,
        )

        self.assertEqual(len(user_a_questions), 15)
        self.assertEqual(len(user_b_questions), 15)
        self.assertEqual(
            [item.title for item in fake_db.questions[:15]],
            [f"React candidate B question {index}" for index in range(1, 16)],
        )
        self.assertEqual(
            [item.title for item in fake_db.questions[15:]],
            [f"Python candidate A question {index}" for index in range(1, 16)],
        )
        self.assertTrue(all(item.expected_hints == "" for item in fake_db.questions))
        prompt = client.models.generate_content.call_args.kwargs["contents"]
        self.assertIn('"FastAPI"', prompt)
        self.assertIn('"TypeScript"', prompt)
        self.assertNotIn("Private Candidate", prompt)
        self.assertNotIn("example.test", prompt)
        self.assertNotIn("Private Company", prompt)
        self.assertNotIn("Built REST APIs", prompt)
        self.assertNotIn("Used Python and Docker", prompt)
        self.assertIn("Do not include an answer", prompt)
        self.assertNotIn("expected_hints", prompt)

    @patch.object(ai_questions.settings, "GEMINI_API_KEY", "configured-test-key")
    @patch.object(ai_questions.genai, "Client")
    def test_ai_failure_raises_without_falling_back_to_seed_questions(self, client_class):
        client = client_class.return_value
        client.models.generate_content.side_effect = APIError(503, {"message": "Unavailable"})
        fake_db = FakeDB()

        with self.assertRaises(ai_questions.QuestionGenerationError):
            ai_questions.get_interview_questions_for_pair(
                db=cast(Session, fake_db),
                topic="Python",
                user_a=self.user_a,
                user_b=self.user_b,
            )

        self.assertEqual(client.models.generate_content.call_count, 2)
        self.assertEqual(fake_db.questions, [])

    @patch.object(ai_questions.settings, "GEMINI_API_KEY", "")
    @patch.object(ai_questions.genai, "Client")
    def test_missing_api_key_returns_a_clear_generation_error(self, client_class):
        with self.assertRaisesRegex(ai_questions.QuestionGenerationError, "not configured"):
            ai_questions.get_interview_questions_for_pair(
                db=cast(Session, FakeDB()),
                topic="Python",
                user_a=self.user_a,
                user_b=self.user_b,
            )

        client_class.assert_not_called()

    @patch("app.api.routes.slots.create_slot_and_match")
    def test_booking_returns_service_unavailable_when_ai_generation_fails(self, create_slot):
        create_slot.side_effect = ai_questions.QuestionGenerationError("AI suggestions are unavailable.")
        fake_db = FakeDB()

        with self.assertRaises(HTTPException) as raised:
            book_slot(
                slot_in=SlotCreate(topic="Python", slot_time=datetime.now(timezone.utc)),
                db=cast(Session, fake_db),
                current_user=self.user_a,
            )

        self.assertEqual(raised.exception.status_code, 503)
        self.assertEqual(fake_db.rollback_count, 1)

    @patch("app.api.routes.sessions.get_interview_questions_for_pair")
    def test_existing_underfilled_session_is_refreshed_on_room_load(self, generate_questions):
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(
            engine,
            tables=[User.__table__, InterviewSession.__table__, Question.__table__],
        )
        test_session = sessionmaker(bind=engine)()
        try:
            user_a = User(
                full_name="Candidate A",
                email="candidate-a@room.test",
                hashed_password="not-a-real-password",
                skills=["Python"],
                experience_level="Junior",
            )
            user_b = User(
                full_name="Candidate B",
                email="candidate-b@room.test",
                hashed_password="not-a-real-password",
                skills=["React"],
                experience_level="Senior",
            )
            old_questions = [
                Question(
                    topic="Python",
                    difficulty="Easy",
                    title="Previously generated question A",
                    description="An older AI-generated question.",
                    expected_hints="Old answer text.",
                ),
                Question(
                    topic="Python",
                    difficulty="Hard",
                    title="Previously generated question B",
                    description="Another older AI-generated question.",
                    expected_hints="Another old answer.",
                ),
            ]
            test_session.add_all([user_a, user_b, *old_questions])
            test_session.flush()
            interview = InterviewSession(
                room_code="MS-LEGACY",
                user_a_id=user_a.id,
                user_b_id=user_b.id,
                scheduled_time=datetime.now(timezone.utc),
                topic="Python",
                user_a_questions=[old_questions[0].id],
                user_b_questions=[old_questions[1].id],
                status="SCHEDULED",
            )
            test_session.add(interview)
            test_session.commit()

            def generate_for_profiles(db, topic, user_a, user_b):
                del user_a, user_b
                questions_for_a = [
                    Question(
                        topic=topic,
                        difficulty="Medium",
                        title=f"Unique A question {index}",
                        description=f"Profile-specific question for candidate A number {index}.",
                        expected_hints="",
                    )
                    for index in range(1, 16)
                ]
                questions_for_b = [
                    Question(
                        topic=topic,
                        difficulty="Medium",
                        title=f"Unique B question {index}",
                        description=f"Profile-specific question for candidate B number {index}.",
                        expected_hints="",
                    )
                    for index in range(1, 16)
                ]
                db.add_all([*questions_for_a, *questions_for_b])
                db.flush()
                return (
                    [item.id for item in questions_for_b],
                    [item.id for item in questions_for_a],
                )

            generate_questions.side_effect = generate_for_profiles
            result = session_routes.get_room_details("MS-LEGACY", test_session, user_a)

            self.assertEqual(
                len(result["questions_to_ask"]),
                15,
            )
            self.assertEqual(result["questions_to_ask"][0].title, "Unique B question 1")
            self.assertEqual(result["questions_to_ask"][-1].title, "Unique B question 15")
            self.assertEqual(
                interview.user_a_questions,
                [item.id for item in test_session.query(Question).filter(Question.title.like("Unique B%")).all()],
            )
            self.assertNotIn(
                "expected_hints",
                SessionRoomDetail.model_validate(result).questions_to_ask[0].model_dump(),
            )
            generate_questions.assert_called_once()
        finally:
            test_session.close()
            engine.dispose()


if __name__ == "__main__":
    unittest.main()

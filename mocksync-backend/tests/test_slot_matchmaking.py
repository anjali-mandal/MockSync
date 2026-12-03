import unittest
from datetime import datetime, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db.session import Base
from app.models.session import InterviewSession
from app.models.slot import AvailabilitySlot
from app.models.user import User
from app.services import matchmaking


class SlotMatchmakingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(
            self.engine,
            tables=[User.__table__, AvailabilitySlot.__table__, InterviewSession.__table__],
        )
        self.db = sessionmaker(bind=self.engine)()
        self.user_a = User(
            full_name="Candidate A",
            email="candidate-a@slots.test",
            hashed_password="not-a-real-password",
        )
        self.user_b = User(
            full_name="Candidate B",
            email="candidate-b@slots.test",
            hashed_password="not-a-real-password",
        )
        self.db.add_all([self.user_a, self.user_b])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_different_users_can_create_and_match_the_same_time(self):
        slot_time = datetime(2030, 1, 1, 12, 0, tzinfo=timezone.utc)
        original_generator = matchmaking.get_interview_questions_for_pair
        matchmaking.get_interview_questions_for_pair = lambda **kwargs: ([], [])
        self.addCleanup(
            setattr,
            matchmaking,
            "get_interview_questions_for_pair",
            original_generator,
        )

        first_result = matchmaking.create_slot_and_match(
            self.db, self.user_a, "Python", slot_time
        )
        second_result = matchmaking.create_slot_and_match(
            self.db, self.user_b, "Python", slot_time
        )

        self.assertFalse(first_result["matched"])
        self.assertTrue(second_result["matched"])
        self.assertEqual(
            self.db.query(AvailabilitySlot).filter(
                AvailabilitySlot.slot_time == slot_time
            ).count(),
            2,
        )

    def test_same_user_cannot_create_another_active_slot_at_same_time(self):
        slot_time = datetime(2030, 1, 1, 12, 0, tzinfo=timezone.utc)
        matchmaking.create_slot_and_match(self.db, self.user_a, "Python", slot_time)

        with self.assertRaisesRegex(ValueError, "pehle se ek slot"):
            matchmaking.create_slot_and_match(
                self.db, self.user_a, "Python", slot_time
            )

        self.assertEqual(
            self.db.query(AvailabilitySlot).filter(
                AvailabilitySlot.user_id == self.user_a.id,
                AvailabilitySlot.slot_time == slot_time,
            ).count(),
            1,
        )


if __name__ == "__main__":
    unittest.main()

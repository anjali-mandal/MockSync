from fastapi import WebSocket
from typing import Dict, List


class RoomConnectionManager:
    def __init__(self):
        self.active_rooms: Dict[str, List[dict]] = {}
        self.room_code_state: Dict[str, dict] = {}
        self.active_calls: Dict[str, dict] = {}

    async def connect(self, room_code: str, user_id: int, user_name: str, websocket: WebSocket):
        await websocket.accept()
        if room_code not in self.active_rooms:
            self.active_rooms[room_code] = []

        self.active_rooms[room_code] = [
            conn for conn in self.active_rooms[room_code] if conn["user_id"] != user_id
        ]
        self.active_rooms[room_code].append({
            "user_id": user_id,
            "user_name": user_name,
            "websocket": websocket
        })

        if room_code in self.room_code_state:
            await websocket.send_json({
                "type": "code_sync_init",
                "payload": self.room_code_state[room_code]
            })

        await self.broadcast_to_others(
            room_code=room_code,
            sender_id=user_id,
            message={
                "type": "peer_joined",
                "sender_id": user_id,
                "sender_name": user_name,
                "active_users": len(self.active_rooms[room_code])
            }
        )

        active_call = self.active_calls.get(room_code)
        if active_call and active_call["caller_id"] != user_id:
            await websocket.send_json({
                "type": "call_started",
                "sender_id": active_call["caller_id"],
                "sender_name": active_call["caller_name"],
                "room_code": room_code
            })
            for message in active_call["signals"]:
                await websocket.send_json(message)

    async def start_call(
        self,
        room_code: str,
        caller_id: int,
        caller_name: str,
        partner_id: int
    ):
        self.active_calls[room_code] = {
            "caller_id": caller_id,
            "caller_name": caller_name,
            "signals": []
        }
        message = {
            "type": "call_started",
            "sender_id": caller_id,
            "sender_name": caller_name,
            "room_code": room_code
        }
        await self.broadcast_to_others(room_code, caller_id, message)
        await self.notify_user(partner_id, message, exclude_room=room_code)

    def remember_call_signal(self, room_code: str, sender_id: int, message: dict):
        active_call = self.active_calls.get(room_code)
        signal = message.get("signal")
        if (
            active_call
            and active_call["caller_id"] == sender_id
            and isinstance(signal, dict)
            and ("offer" in signal or "candidate" in signal)
        ):
            active_call["signals"].append(message)

    def complete_call(self, room_code: str, responder_id: int):
        active_call = self.active_calls.get(room_code)
        if active_call and active_call["caller_id"] != responder_id:
            self.active_calls.pop(room_code, None)

    def get_active_call(self, room_code: str):
        active_call = self.active_calls.get(room_code)
        if not active_call:
            return None
        return {
            "caller_id": active_call["caller_id"],
            "caller_name": active_call["caller_name"]
        }

    def disconnect(self, room_code: str, user_id: int):
        if room_code in self.active_rooms:
            self.active_rooms[room_code] = [
                conn for conn in self.active_rooms[room_code] if conn["user_id"] != user_id
            ]
            if not self.active_rooms[room_code]:
                del self.active_rooms[room_code]
                self.room_code_state.pop(room_code, None)

        active_call = self.active_calls.get(room_code)
        if active_call and active_call["caller_id"] == user_id:
            self.active_calls.pop(room_code, None)

    async def broadcast_to_others(self, room_code: str, sender_id: int, message: dict):
        if room_code not in self.active_rooms:
            return
        for conn in self.active_rooms[room_code]:
            if conn["user_id"] != sender_id:
                await conn["websocket"].send_json(message)

    async def notify_user(self, user_id: int, message: dict, exclude_room: str | None = None):
        for room_code, connections in list(self.active_rooms.items()):
            if room_code == exclude_room:
                continue
            for conn in connections:
                if conn["user_id"] == user_id:
                    await conn["websocket"].send_json(message)

    def save_code_state(self, room_code: str, language: str, code: str):
        self.room_code_state[room_code] = {"language": language, "code": code}


manager = RoomConnectionManager()

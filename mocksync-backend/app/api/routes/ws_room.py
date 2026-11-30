from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, Query
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.models.session import InterviewSession
from app.services.ws_manager import manager

router = APIRouter(tags=["Real-Time Interview Room (WebSocket)"])

def _authenticate_ws_user(token: str, db: Session) -> User | None:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            return None
        return db.query(User).filter(User.id == int(user_id)).first()
    except JWTError:
        return None

@router.websocket("/ws/room/{room_code}")
async def interview_room_websocket(
    websocket: WebSocket,
    room_code: str,
    token: str = Query(...),
    db: Session = Depends(get_db)
):
    room_code = room_code.upper()
    user = _authenticate_ws_user(token, db)
    if not user:
        await websocket.close(code=1008, reason="Invalid JWT token")
        return

    session = db.query(InterviewSession).filter(InterviewSession.room_code == room_code).first()
    if not session or user.id not in [session.user_a_id, session.user_b_id]:
        await websocket.close(code=1008, reason="Unauthorized room access")
        return

    await manager.connect(room_code=room_code, user_id=user.id, user_name=user.full_name, websocket=websocket)

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "webrtc_signal":
                signal = data.get("signal")
                message = {
                    "type": "webrtc_signal",
                    "sender_id": user.id,
                    "sender_name": user.full_name,
                    "signal": signal
                }
                if isinstance(signal, dict) and "answer" in signal:
                    manager.complete_call(room_code, user.id)
                else:
                    manager.remember_call_signal(room_code, user.id, message)
                await manager.broadcast_to_others(
                    room_code=room_code,
                    sender_id=user.id,
                    message=message
                )

            elif msg_type == "call_started":
                partner_id = (
                    session.user_b_id if user.id == session.user_a_id else session.user_a_id
                )
                await manager.start_call(
                    room_code=room_code,
                    caller_id=user.id,
                    caller_name=user.full_name,
                    partner_id=partner_id
                )

            elif msg_type == "code_update":
                language = data.get("language", "python")
                code = data.get("code", "")
                manager.save_code_state(room_code, language, code)
                await manager.broadcast_to_others(
                    room_code=room_code,
                    sender_id=user.id,
                    message={
                        "type": "code_update",
                        "sender_id": user.id,
                        "language": language,
                        "code": code
                    }
                )

            elif msg_type == "chat_message":
                await manager.broadcast_to_others(
                    room_code=room_code,
                    sender_id=user.id,
                    message={
                        "type": "chat_message",
                        "sender_id": user.id,
                        "sender_name": user.full_name,
                        "text": data.get("text", "")
                    }
                )

    except WebSocketDisconnect:
        manager.disconnect(room_code, user.id)
        await manager.broadcast_to_others(
            room_code=room_code,
            sender_id=user.id,
            message={
                "type": "peer_left",
                "sender_id": user.id,
                "sender_name": user.full_name
            }
        )

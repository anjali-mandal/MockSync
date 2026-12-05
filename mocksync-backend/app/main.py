from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.session import get_db
from app.api.routes import auth, slots, sessions, feedback, ws_room, dashboard, profiles

app = FastAPI(
    title="InterviewArena API",
    description="Real-Time Peer-to-Peer Technical Mock Interview Platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(slots.router)
app.include_router(sessions.router)
app.include_router(feedback.router)
app.include_router(ws_room.router)
app.include_router(dashboard.router)
app.include_router(profiles.router)

@app.get("/")
def root():
    return {"message": "Welcome to InterviewArena API! Visit /docs for API documentation."}

@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}

@app.get("/test-room")
def serve_test_room():
    return FileResponse("test_room.html")

from __future__ import annotations

import uuid

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session, selectinload

from .config import settings
from .database import get_db
from .models import AnonSession, User
from .security import decode_token


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(settings.cookie_name)
    if not token:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(401, "Non authentifié.")
    try:
        payload = decode_token(token)
        user = db.get(User, uuid.UUID(payload["sub"]))
    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(401, "Session expirée. Reconnectez-vous.")
    if not user or not user.is_active or not user.is_verified:
        raise HTTPException(401, "Compte inactif ou non vérifié.")
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Accès réservé aux administrateurs.")
    return user


def get_session_or_404(db: Session, session_id: uuid.UUID, user: User) -> AnonSession:
    """Un utilisateur ne voit que ses sessions (404, pas 403 : on ne révèle pas l'existence)."""
    s = db.get(
        AnonSession, session_id,
        options=[selectinload(AnonSession.mapping), selectinload(AnonSession.reinjections),
                 selectinload(AnonSession.owner)],
    )
    if not s or (user.role != "admin" and s.owner_id != user.id):
        raise HTTPException(404, "Session introuvable.")
    return s

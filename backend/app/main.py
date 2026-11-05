from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from starlette.middleware.base import BaseHTTPMiddleware

from .config import settings
from .database import Base, SessionLocal, engine
from .models import User
from .routers import admin, auth, sessions
from .security import hash_password

log = logging.getLogger("oboros")


def _bootstrap_admin() -> None:
    if not (settings.admin_email and settings.admin_password):
        return
    with SessionLocal() as db:
        email = settings.admin_email.lower()
        if db.scalar(select(User).where(User.email == email)):
            return
        db.add(User(email=email, password_hash=hash_password(settings.admin_password),
                    role="admin", is_verified=True))
        db.commit()
        log.warning("Compte administrateur créé : %s (changez le mot de passe !)", email)


def _warm_up_nlp() -> None:
    """Charge spaCy/Presidio en arrière-plan pour que la 1re requête ne paie pas le démarrage."""
    try:
        from .services.detector import _analyzer
        _analyzer()
        log.info("Moteur NLP prêt.")
    except Exception:
        log.exception("Échec du chargement du moteur NLP")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.environment == "dev":
        Base.metadata.create_all(engine)  # en prod : backend/sql/schema.sql
    _bootstrap_admin()
    threading.Thread(target=_warm_up_nlp, daemon=True).start()
    yield


class SecurityHeaders(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "no-referrer")
        resp.headers.setdefault("Cache-Control", "no-store")
        return resp


app = FastAPI(title=settings.app_name, lifespan=lifespan,
              docs_url="/docs" if settings.environment == "dev" else None, redoc_url=None)
app.add_middleware(SecurityHeaders)
app.add_middleware(
    CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
)
app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(admin.router)


@app.get("/health")
def health():
    return {"status": "ok"}

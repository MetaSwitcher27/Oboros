from __future__ import annotations

import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..audit import audit
from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import OtpCode, User
from ..schemas import LoginIn, RegisterIn, ResendOtpIn, UserOut, VerifyOtpIn
from ..security import create_access_token, hash_otp, hash_password, verify_password
from ..services.otp import deliver_otp

router = APIRouter(prefix="/auth", tags=["auth"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _issue_otp(db: Session, user: User, purpose: str, channel: str) -> str:
    last = db.scalar(
        select(OtpCode).where(OtpCode.user_id == user.id).order_by(OtpCode.created_at.desc()).limit(1)
    )
    if last and (_now() - last.created_at).total_seconds() < settings.otp_resend_seconds:
        raise HTTPException(429, f"Patientez {settings.otp_resend_seconds} secondes avant un nouvel envoi.")
    code = f"{secrets.randbelow(10**6):06d}"
    db.add(OtpCode(
        user_id=user.id, code_hash=hash_otp(user.id, code), channel=channel, purpose=purpose,
        expires_at=_now() + timedelta(minutes=settings.otp_ttl_minutes),
    ))
    db.commit()
    return code


def _channel_for(user: User) -> str:
    return "sms" if user.otp_channel == "sms" and user.phone else "email"


def _set_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        settings.cookie_name, create_access_token(user.id, user.role),
        max_age=settings.access_token_minutes * 60, httponly=True,
        secure=settings.cookie_secure, samesite="lax", path="/",
    )


@router.post("/register", status_code=202)
def register(body: RegisterIn, request: Request, bg: BackgroundTasks, db: Session = Depends(get_db)):
    if body.channel == "sms" and not body.phone:
        raise HTTPException(422, "Un numéro de téléphone est requis pour la vérification par SMS.")
    email = body.email.lower()
    user = db.scalar(select(User).where(User.email == email))
    generic = {"status": "otp_sent", "channel": body.channel}
    if user and user.is_verified:
        return generic  # réponse identique : pas d'énumération de comptes
    if not user:
        user = User(email=email, phone=body.phone, otp_channel=body.channel,
                    password_hash=hash_password(body.password), role="user")
        db.add(user)
        db.commit()
        audit(db, request, user, "USER_REGISTER", "user", user.id)
    channel = _channel_for(user)
    code = _issue_otp(db, user, "register", channel)
    bg.add_task(deliver_otp, channel, user.email, user.phone, code)
    return generic


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, bg: BackgroundTasks,
          db: Session = Depends(get_db)):
    email = body.email.lower()
    user = db.scalar(select(User).where(User.email == email))
    if not verify_password(body.password, user.password_hash if user else None):
        audit(db, request, None, "LOGIN_FAILED", "user", None, {"email": email}, email=email)
        raise HTTPException(401, "Identifiants incorrects.")
    assert user is not None
    if not user.is_active:
        raise HTTPException(403, "Compte désactivé. Contactez un administrateur.")

    if not user.is_verified or settings.require_login_2fa:
        purpose = "login" if user.is_verified else "register"
        channel = _channel_for(user)
        code = _issue_otp(db, user, purpose, channel)
        bg.add_task(deliver_otp, channel, user.email, user.phone, code)
        response.status_code = 202
        return {"status": "otp_required", "channel": channel}

    user.last_login_at = _now()
    db.commit()
    _set_cookie(response, user)
    audit(db, request, user, "LOGIN", "user", user.id)
    return {"status": "ok", "user": UserOut.model_validate(user)}


@router.post("/verify-otp")
def verify_otp(body: VerifyOtpIn, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    otp = None
    if user:
        otp = db.scalar(
            select(OtpCode)
            .where(OtpCode.user_id == user.id, OtpCode.consumed_at.is_(None))
            .order_by(OtpCode.created_at.desc()).limit(1)
        )
    invalid = HTTPException(400, "Code invalide ou expiré.")
    if not user or not otp or otp.expires_at < _now() or otp.attempts >= settings.otp_max_attempts:
        raise invalid
    if not hmac.compare_digest(otp.code_hash, hash_otp(user.id, body.code)):
        otp.attempts += 1
        db.commit()
        audit(db, request, user, "OTP_FAILED", "user", user.id)
        raise invalid
    otp.consumed_at = _now()
    user.is_verified = True
    user.last_login_at = _now()
    db.commit()
    _set_cookie(response, user)
    audit(db, request, user, "LOGIN", "user", user.id, {"via": "otp", "purpose": otp.purpose})
    return {"status": "ok", "user": UserOut.model_validate(user)}


@router.post("/resend-otp", status_code=202)
def resend_otp(body: ResendOtpIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user and user.is_active:
        purpose = "login" if user.is_verified else "register"
        channel = _channel_for(user)
        code = _issue_otp(db, user, purpose, channel)
        bg.add_task(deliver_otp, channel, user.email, user.phone, code)
    return {"status": "otp_sent"}


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(settings.cookie_name, path="/")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user

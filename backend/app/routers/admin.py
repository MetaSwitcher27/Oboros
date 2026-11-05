from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..audit import audit
from ..database import get_db
from ..deps import require_admin
from ..models import AnonSession, AuditLog, User
from ..schemas import (AuditLogOut, AuditPage, SessionAdminOut, SessionPatch, UserOut, UserPatch)
from ..services import storage

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/sessions", response_model=list[SessionAdminOut])
def all_sessions(db: Session = Depends(get_db)):
    stmt = (
        select(AnonSession)
        .options(selectinload(AnonSession.reinjections), selectinload(AnonSession.owner))
        .order_by(AnonSession.created_at.desc())
    )
    return db.scalars(stmt).all()


@router.patch("/sessions/{session_id}", response_model=SessionAdminOut)
def patch_session(session_id: uuid.UUID, body: SessionPatch, request: Request,
                  db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    s = db.get(AnonSession, session_id,
               options=[selectinload(AnonSession.reinjections), selectinload(AnonSession.owner)])
    if not s:
        raise HTTPException(404, "Session introuvable.")
    changes = body.model_dump(exclude_none=True)
    for k, v in changes.items():
        setattr(s, k, v)
    db.commit()
    audit(db, request, admin, "ADMIN_SESSION_UPDATE", "session", s.id, changes)
    return s


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session(session_id: uuid.UUID, request: Request, db: Session = Depends(get_db),
                   admin: User = Depends(require_admin)):
    s = db.get(AnonSession, session_id)
    if not s:
        raise HTTPException(404, "Session introuvable.")
    details = {"name": s.name, "owner_id": str(s.owner_id)}
    db.delete(s)  # cascade : mapping chiffré + historique de ré-injection
    db.commit()
    storage.purge(session_id)
    audit(db, request, admin, "ADMIN_SESSION_DELETE", "session", session_id, details)
    return Response(status_code=204)


@router.get("/audit-logs", response_model=AuditPage)
def audit_logs(
    action: str | None = None, user_email: str | None = None,
    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conds = []
    if action:
        conds.append(AuditLog.action == action)
    if user_email:
        conds.append(AuditLog.user_email.ilike(f"%{user_email}%"))
    total = db.scalar(select(func.count()).select_from(AuditLog).where(*conds)) or 0
    items = db.scalars(
        select(AuditLog).where(*conds).order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit).offset(offset)
    ).all()
    return AuditPage(total=total, items=[AuditLogOut.model_validate(i) for i in items])


@router.get("/users", response_model=list[UserOut])
def users(db: Session = Depends(get_db)):
    return db.scalars(select(User).order_by(User.created_at.desc())).all()


@router.patch("/users/{user_id}", response_model=UserOut)
def patch_user(user_id: uuid.UUID, body: UserPatch, request: Request, db: Session = Depends(get_db),
               admin: User = Depends(require_admin)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "Utilisateur introuvable.")
    if u.id == admin.id and (body.is_active is False or body.role == "user"):
        raise HTTPException(400, "Vous ne pouvez pas retirer vos propres droits ni vous désactiver.")
    changes = body.model_dump(exclude_none=True)
    for k, v in changes.items():
        setattr(u, k, v)
    db.commit()
    audit(db, request, admin, "ADMIN_USER_UPDATE", "user", u.id, changes)
    return u

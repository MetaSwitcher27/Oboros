from __future__ import annotations

from fastapi import Request
from sqlalchemy.orm import Session

from .models import AuditLog, User


def audit(
    db: Session,
    request: Request | None,
    user: User | None,
    action: str,
    resource_type: str | None = None,
    resource_id: object | None = None,
    details: dict | None = None,
    email: str | None = None,
) -> None:
    """Ajoute une ligne au journal d'audit (append-only côté base : trigger PostgreSQL)."""
    db.add(
        AuditLog(
            user_id=user.id if user else None,
            user_email=(user.email if user else email),
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id is not None else None,
            ip=(request.client.host if request and request.client else None),
            user_agent=((request.headers.get("user-agent") or "")[:255] if request else None),
            details=details,
        )
    )
    db.commit()

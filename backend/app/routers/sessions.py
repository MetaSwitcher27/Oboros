from __future__ import annotations

import uuid
from collections import Counter
from pathlib import Path
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..audit import audit
from ..config import settings
from ..database import get_db
from ..deps import get_current_user, get_session_or_404
from ..models import AnonSession, ReinjectionRun, User
from ..schemas import CompareOut, EntityOut, ReinjectionOut, SessionOut
from ..services import mapping as mapping_svc
from ..services import pipeline, storage
from ..services.documents import (LABEL_RE, DocumentError, detect_kind, extension_for, extract_text,
                                  mime_for, safe_filename)

# NB : ce routeur n'expose AUCUNE route de modification ni de suppression de session.
router = APIRouter(prefix="/sessions", tags=["sessions"])
_MAX = settings.max_upload_mb * 1024 * 1024


def _read_upload(file: UploadFile) -> bytes:
    data = file.file.read(_MAX + 1)
    if not data:
        raise HTTPException(400, "Fichier vide.")
    if len(data) > _MAX:
        raise HTTPException(413, f"Fichier trop volumineux (max {settings.max_upload_mb} Mo).")
    return data


def _download(data: bytes, filename: str, mime: str) -> Response:
    return Response(
        data, media_type=mime,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("", response_model=SessionOut, status_code=201)
def create_session(
    request: Request,
    file: UploadFile = File(...),
    name: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Anonymise un document et crée la session correspondante."""
    data = _read_upload(file)
    filename = safe_filename(file.filename)
    try:
        result = pipeline.anonymize(filename, data)
    except DocumentError as e:
        raise HTTPException(422, str(e))

    sid = uuid.uuid4()
    try:
        storage.put(sid, "original", data)
        storage.put(sid, "tagged", result.tagged)
        session = AnonSession(
            id=sid, owner_id=user.id, name=(name or Path(filename).stem)[:200], kind=result.kind,
            status="review" if result.leaks else "ready", original_filename=filename,
            mime_type=mime_for(result.kind, data), size_bytes=len(data),
            entity_count=len(result.mapping), leak_warnings=len(result.leaks),
        )
        db.add(session)
        mapping_svc.seal(db, sid, result.mapping)
        db.commit()
    except Exception:
        db.rollback()
        storage.purge(sid)
        raise
    audit(db, request, user, "SESSION_CREATE", "session", sid,
          {"kind": result.kind, "entities": len(result.mapping), "leaks": len(result.leaks)})
    db.refresh(session, attribute_names=["reinjections"])
    return session


@router.get("", response_model=list[SessionOut])
def list_sessions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = (
        select(AnonSession).where(AnonSession.owner_id == user.id)
        .options(selectinload(AnonSession.reinjections))
        .order_by(AnonSession.created_at.desc())
    )
    return db.scalars(stmt).all()


@router.get("/{session_id}", response_model=SessionOut)
def get_session(session_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return get_session_or_404(db, session_id, user)


@router.get("/{session_id}/download/{which}")
def download(
    session_id: uuid.UUID, which: Literal["original", "tagged"], request: Request,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    s = get_session_or_404(db, session_id, user)
    data = storage.get(s.id, which)
    audit(db, request, user, f"DOWNLOAD_{which.upper()}", "session", s.id)
    stem = Path(s.original_filename).stem
    ext = extension_for(s.kind, s.original_filename, data)
    fname = f"{stem}{ext}" if which == "original" else f"{stem}.anonymise{ext}"
    return _download(data, fname, mime_for(s.kind, data))


@router.get("/{session_id}/compare", response_model=CompareOut)
def compare(session_id: uuid.UUID, request: Request, db: Session = Depends(get_db),
            user: User = Depends(get_current_user)):
    """Texte original + texte étiqueté + entités (valeurs réelles : action journalisée)."""
    s = get_session_or_404(db, session_id, user)
    mapping = mapping_svc.load(s)
    try:
        original = extract_text(s.kind, storage.get(s.id, "original"))
        tagged = extract_text(s.kind, storage.get(s.id, "tagged"))
    except DocumentError as e:
        raise HTTPException(422, str(e))
    counts = Counter(m.group(0) for m in LABEL_RE.finditer(tagged))
    audit(db, request, user, "MAPPING_REVEAL", "session", s.id)
    return CompareOut(
        original_text=original, tagged_text=tagged,
        entities=[EntityOut(label=k, type=v["type"], value=v["value"], occurrences=counts.get(k, 0))
                  for k, v in mapping.items()],
    )


@router.post("/{session_id}/reinject", response_model=ReinjectionOut, status_code=201)
def reinject(
    session_id: uuid.UUID, request: Request, file: UploadFile = File(...),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """Ré-injecte les vraies données dans un document étiqueté avec les codes de cette session."""
    s = get_session_or_404(db, session_id, user)
    data = _read_upload(file)
    filename = safe_filename(file.filename)
    try:
        result = pipeline.reinject(filename, data, mapping_svc.load(s))
    except DocumentError as e:
        raise HTTPException(422, str(e))

    run = ReinjectionRun(
        id=uuid.uuid4(), session_id=s.id, user_id=user.id, input_filename=filename,
        resolved_count=sum(result.resolved.values()), unresolved_labels=result.unresolved,
        output_size=len(result.output),
    )
    storage.put(s.id, f"reinjection-{run.id}", result.output)
    db.add(run)
    db.commit()
    audit(db, request, user, "REINJECT", "session", s.id,
          {"run": str(run.id), "resolved": run.resolved_count, "unresolved": len(result.unresolved)})
    return run


@router.get("/{session_id}/reinjections", response_model=list[ReinjectionOut])
def list_reinjections(session_id: uuid.UUID, db: Session = Depends(get_db),
                      user: User = Depends(get_current_user)):
    return get_session_or_404(db, session_id, user).reinjections


@router.get("/{session_id}/reinjections/{run_id}/download")
def download_reinjection(session_id: uuid.UUID, run_id: uuid.UUID, request: Request,
                         db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    s = get_session_or_404(db, session_id, user)
    run = next((r for r in s.reinjections if r.id == run_id), None)
    if not run:
        raise HTTPException(404, "Ré-injection introuvable.")
    data = storage.get(s.id, f"reinjection-{run.id}")
    kind = detect_kind(run.input_filename, data)
    audit(db, request, user, "DOWNLOAD_REINJECTION", "session", s.id, {"run": str(run.id)})
    stem = Path(run.input_filename).stem.replace(".anonymise", "")
    return _download(data, f"{stem}.reinjecte{extension_for(kind, run.input_filename, data)}",
                     mime_for(kind, data))

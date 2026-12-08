"""Chat: text messages, file attachments (.md/.pdf) and drawings. Binary data goes to Cloudinary."""
import asyncio
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db import get_db
from ..helpers import get_project, message_out, require_status
from ..models import LIVE, AttKind, Attachment, Message, Sender, User
from ..schemas import MessageIn, MessageOut
from ..security import current_user, customer_only
from ..services import cloud, extract

router = APIRouter(prefix="/api/v1", tags=["messages"])


@router.get("/projects/{pid}/messages", response_model=list[MessageOut])
async def list_messages(
    pid: uuid.UUID,
    since: datetime | None = Query(None, description="ISO time of the last message you have (for polling)"),
    limit: int = Query(500, ge=1, le=1000),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    await get_project(db, pid, user)
    q = select(Message).where(Message.project_id == pid)
    if since:
        q = q.where(Message.created_at > (since if since.tzinfo else since.replace(tzinfo=timezone.utc)))
    rows = (await db.execute(q.order_by(Message.created_at, Message.id).limit(limit))).scalars().all()
    return [message_out(m) for m in rows]


@router.post("/projects/{pid}/messages", response_model=MessageOut, status_code=201)
async def send_message(pid: uuid.UUID, body: MessageIn, user: User = Depends(current_user),
                       db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user)
    require_status(p, *LIVE)  # closed conversations are read-only
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "Type a message first")
    m = Message(project_id=pid, sender=Sender(user.role.value), text=text)
    db.add(m)
    await db.commit()
    return message_out(m)


async def _read_limited(file: UploadFile, limit: int) -> bytes:
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"File is larger than {limit // 1_000_000} MB")
    if not data:
        raise HTTPException(422, "Empty file")
    return data


@router.post("/projects/{pid}/attachments", response_model=MessageOut, status_code=201)
async def upload_attachment(
    pid: uuid.UUID,
    kind: AttKind = Form(..., description="'file' for .md/.pdf, 'draw' for the canvas PNG"),
    file: UploadFile = File(...),
    user: User = Depends(customer_only),  # only customers attach/draw, like the frontend
    db: AsyncSession = Depends(get_db),
):
    p = await get_project(db, pid, user)
    require_status(p, *LIVE)

    if kind == AttKind.draw:
        data = await _read_limited(file, settings.max_drawing_bytes)
        try:
            blank = await asyncio.to_thread(extract.inspect_drawing, data)
        except ValueError as e:
            raise HTTPException(422, str(e))
        name, ext, rtype, mime, text = "drawing.png", "png", "image", "image/png", None
    else:
        name = extract.safe_filename(file.filename or "")
        ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
        if ext not in ("md", "pdf"):
            raise HTTPException(422, "Only .md and .pdf files are allowed")
        data = await _read_limited(file, settings.max_upload_bytes)
        if ext == "pdf":
            if not data.startswith(b"%PDF"):
                raise HTTPException(422, "That file is not a valid PDF")
            text = await asyncio.to_thread(extract.pdf_text, data)
            mime = "application/pdf"
        else:
            if b"\x00" in data[:4096]:
                raise HTTPException(422, "That file is not a text document")
            text = extract.md_text(data)
            mime = "text/markdown"
        blank, rtype = False, "raw"

    try:
        up = await cloud.upload(data, pid, ext, rtype)
    except cloud.CloudError as e:
        raise HTTPException(503, str(e))

    att = Attachment(
        project_id=pid, uploader_id=user.id, kind=kind, filename=name, mime=mime, size_bytes=len(data),
        cld_public_id=up["public_id"], cld_resource_type=up["resource_type"],
        cld_format=up["format"] if rtype == "image" else None, is_blank=blank,
        extracted_text=text,  # drawings stay None until the analyzer sends them to Qwen
    )
    msg = Message(project_id=pid, sender=Sender.customer, text="", attachment=att)
    try:
        db.add_all([att, msg])
        await db.commit()
    except Exception:
        await db.rollback()
        await cloud.destroy(up["public_id"], up["resource_type"])  # don't leave an orphan in Cloudinary
        raise
    return message_out(msg)


@router.get("/attachments/{aid}")
async def open_attachment(aid: uuid.UUID, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Participants only. Redirects to a signed Cloudinary URL (usable directly in <img src> / <a href>)."""
    a = await db.get(Attachment, aid)
    if not a:
        raise HTTPException(404, "File not found")
    await get_project(db, a.project_id, user)  # 404 unless the caller is in this project
    try:
        url = cloud.signed_url(a.cld_public_id, a.cld_resource_type, a.cld_format)
    except cloud.CloudError as e:
        raise HTTPException(503, str(e))
    return RedirectResponse(url, status_code=302, headers={"Cache-Control": "private, no-store"})

import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import LIVE, Message, Project, Role, Sender, Status, User
from .schemas import AttachmentOut, Counterpart, Hidden, MessageOut, ProjectOut


async def get_project(db: AsyncSession, pid: uuid.UUID, user: User, lock: bool = False) -> Project:
    """Load a project the user participates in. Non-participants get 404 (not 403) so ids can't be probed."""
    q = select(Project).where(Project.id == pid)
    if lock:
        q = q.with_for_update(of=Project)  # serialises state changes (payments, confirmations)
    p = (await db.execute(q)).scalar_one_or_none()
    if not p or user.id not in (p.customer_id, p.dev_id):
        raise HTTPException(404, "Project not found")
    return p


def is_live(p: Project) -> bool:
    return p.status in LIVE


def require_status(p: Project, *allowed: Status) -> None:
    if p.status not in allowed:
        raise HTTPException(409, f"Not allowed while the project is '{p.status.value}'")


def sys_msg(db: AsyncSession, pid: uuid.UUID, text: str) -> None:
    db.add(Message(project_id=pid, sender=Sender.system, text=text))


def project_out(p: Project, viewer: User) -> ProjectOut:
    is_c = viewer.role == Role.customer
    other = p.developer if is_c else p.customer
    return ProjectOut(
        id=p.id,
        customer_id=p.customer_id,
        dev_id=p.dev_id,
        name=p.name,
        desc=p.desc,
        amount=float(p.amount),
        status=p.status,
        advance_paid=p.advance_paid,
        remaining_paid=p.remaining_paid,
        confirm_c=p.confirm_c,
        confirm_d=p.confirm_d,
        advance_confirmed=p.advance_confirmed,
        advance_paid_at=p.advance_paid_at,
        advance_txn=p.advance_txn,
        remaining_paid_at=p.remaining_paid_at,
        remaining_txn=p.remaining_txn,
        delivered_at=p.delivered_at,
        deliverable=p.deliverable,
        brief="" if is_c else p.brief,  # the analyzer is developer-only
        analysis=None if is_c else p.analysis,
        rated=p.rated,
        completed_at=p.completed_at,
        created=p.created_at,
        hidden=Hidden(customer=p.hidden_customer, developer=p.hidden_developer),
        other=Counterpart(id=other.id, name=other.name, email=None if is_c else other.email),
    )


def message_out(m: Message) -> MessageOut:
    a = m.attachment
    att = (
        AttachmentOut(
            fid=a.id, kind=a.kind, name=a.filename, url=f"/api/v1/attachments/{a.id}",
            size=a.size_bytes, blank=a.is_blank,
        )
        if a
        else None
    )
    return MessageOut(id=m.id, pid=m.project_id, from_=m.sender, text=m.text, att=att, ts=m.created_at)

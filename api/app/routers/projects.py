"""Projects: the same state machine the frontend runs in app.js, now enforced on the server.

clarifying -> ready (dev marks); customer may send the 50% advance any time while clarifying/ready;
ready + advance paid -> ongoing (developer confirms receipt) -> delivered (developer declares the work finished)
-> remaining 50% paid -> both confirm -> finished.   cancel is possible while live.
Payments are simulated (flags, reference numbers and timestamps only). No money moves."""
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..helpers import get_project, is_live, project_out, require_status, sys_msg
from ..models import LIVE, Project, Role, Status, User
from ..schemas import (AmountIn, DeliverIn, HistoryGroup, PayIn, ProjectCreate, ProjectOut, ProjectUpdate,
                       RatingIn)
from ..security import current_user, customer_only, developer_only

router = APIRouter(prefix="/api/v1", tags=["projects"])
GROUPS = {
    "ongoing": [Status.clarifying, Status.ready, Status.ongoing, Status.delivered],
    "completed": [Status.finished],
    "cancelled": [Status.cancelled],
}


_METHODS = {"card": "card", "upi": "UPI", "netbanking": "net banking"}


def _txn(kind: str) -> str:
    return f"DH-{kind}-{secrets.token_hex(4).upper()}"


def _money(p: Project) -> str:
    return f"${float(p.amount) / 2:,.2f}"


def _finish_if_done(p: Project, db: AsyncSession) -> None:
    if p.remaining_paid and p.confirm_c and p.confirm_d:
        p.status = Status.finished
        p.completed_at = datetime.now(timezone.utc)
        sys_msg(db, p.id, "Both parties confirmed payment. Project finished.")


@router.get("/projects", response_model=list[ProjectOut])
async def list_projects(
    group: HistoryGroup = "all",
    history: bool = False,  # True = History page: drop the ones this user cleared
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    is_c = user.role == Role.customer
    q = select(Project).where((Project.customer_id if is_c else Project.dev_id) == user.id)
    if group != "all":
        q = q.where(Project.status.in_(GROUPS[group]))
    if history:
        q = q.where((Project.hidden_customer if is_c else Project.hidden_developer).is_(False))
    rows = (await db.execute(q.order_by(Project.created_at.desc()))).scalars().all()
    return [project_out(p, user) for p in rows]


@router.post("/projects", response_model=ProjectOut)
async def start_project(body: ProjectCreate, user: User = Depends(customer_only), db: AsyncSession = Depends(get_db)):
    """'Chat with <developer>' button: reuse the live project with this developer, else create one."""
    dev = await db.get(User, body.dev_id)
    if not dev or dev.role != Role.developer:
        raise HTTPException(404, "Developer not found")
    existing = (
        await db.execute(
            select(Project).where(
                Project.customer_id == user.id, Project.dev_id == dev.id, Project.status.in_(LIVE)
            )
        )
    ).scalars().first()
    if existing:
        return project_out(existing, user)
    if not dev.available:
        raise HTTPException(409, "This developer is not available for new projects")
    p = Project(customer_id=user.id, dev_id=dev.id, amount=dev.rate)
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return project_out(p, user)


@router.get("/projects/{pid}", response_model=ProjectOut)
async def read_project(pid: uuid.UUID, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return project_out(await get_project(db, pid, user), user)


@router.patch("/projects/{pid}", response_model=ProjectOut)
async def edit_details(pid: uuid.UUID, body: ProjectUpdate, user: User = Depends(customer_only),
                       db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user, lock=True)
    require_status(p, *LIVE)
    if body.name is not None and body.name.strip():
        p.name = body.name.strip()
    if body.desc is not None:
        p.desc = body.desc.strip()
    await db.commit()
    return project_out(p, user)


@router.put("/projects/{pid}/amount", response_model=ProjectOut)
async def set_amount(pid: uuid.UUID, body: AmountIn, user: User = Depends(developer_only),
                     db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.clarifying, Status.ready)
    if p.advance_paid:
        raise HTTPException(409, "The amount is locked once the customer has paid the advance")
    p.amount = body.amount
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/ready", response_model=ProjectOut)
async def mark_ready(pid: uuid.UUID, user: User = Depends(developer_only), db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.clarifying)
    if not float(p.amount) > 0:
        raise HTTPException(422, "Set an agreed amount first")
    p.status = Status.ready
    sys_msg(db, p.id, "Requirements are ready. The advance is already paid; the developer can now start development."
            if p.advance_paid else "Requirements are ready. Waiting for the 50% advance payment.")
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/advance", response_model=ProjectOut)
async def pay_advance(pid: uuid.UUID, body: PayIn | None = None, user: User = Depends(customer_only),
                      db: AsyncSession = Depends(get_db)):
    """Customer sends the 50% advance (simulated). Allowed from the start of the chat, so the customer
    is never left without a payment option. Development only begins when the developer confirms receipt."""
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.clarifying, Status.ready)
    if p.advance_paid:
        raise HTTPException(409, "Advance already paid")
    if not float(p.amount) > 0:
        raise HTTPException(422, "The developer has not set an amount yet")
    p.advance_paid = True
    p.advance_paid_at = datetime.now(timezone.utc)
    p.advance_txn = _txn("ADV")
    sys_msg(db, p.id, f"Customer sent the 50% advance ({_money(p)}, {_METHODS[(body or PayIn()).method]}, "
                      f"ref {p.advance_txn}). Waiting for the developer to confirm receipt"
                      + (" and start." if p.status == Status.ready else "."))
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/start", response_model=ProjectOut)
async def start_development(pid: uuid.UUID, user: User = Depends(developer_only), db: AsyncSession = Depends(get_db)):
    """Developer confirms the advance has been received and begins work."""
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.ready)
    if not p.advance_paid:
        raise HTTPException(409, "The customer has not paid the advance yet")
    p.advance_confirmed = True
    p.status = Status.ongoing
    sys_msg(db, p.id, "Developer confirmed the advance and started development.")
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/deliver", response_model=ProjectOut)
async def deliver(pid: uuid.UUID, body: DeliverIn, user: User = Depends(developer_only),
                  db: AsyncSession = Depends(get_db)):
    """Developer declares the work finished and sends it to the customer."""
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.ongoing)
    p.deliverable = body.text.strip()
    p.delivered_at = datetime.now(timezone.utc)
    p.status = Status.delivered
    sys_msg(db, p.id, "Developer declared the work finished and sent the deliverable. "
                      "Customer can review it and pay the remaining 50%.")
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/pay-remaining", response_model=ProjectOut)
async def pay_remaining(pid: uuid.UUID, body: PayIn | None = None, user: User = Depends(customer_only),
                        db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.delivered)
    if p.remaining_paid:
        raise HTTPException(409, "Remaining payment already marked as paid")
    p.remaining_paid = True
    p.remaining_paid_at = datetime.now(timezone.utc)
    p.remaining_txn = _txn("REM")
    sys_msg(db, p.id, f"Customer sent the remaining 50% ({_money(p)}, {_METHODS[(body or PayIn()).method]}, "
                      f"ref {p.remaining_txn}). Both parties must now confirm payment.")
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/confirm", response_model=ProjectOut)
async def confirm_payment(pid: uuid.UUID, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Customer: 'Confirm payment completed'. Developer: 'Confirm payment received'."""
    p = await get_project(db, pid, user, lock=True)
    if not p.remaining_paid:
        raise HTTPException(409, "The remaining payment has not been made yet")
    if user.role == Role.customer:
        p.confirm_c = True
    else:
        p.confirm_d = True
    _finish_if_done(p, db)
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/cancel", response_model=ProjectOut)
async def cancel(pid: uuid.UUID, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user, lock=True)
    if not is_live(p):
        raise HTTPException(409, "This project is already closed")
    p.status = Status.cancelled
    sys_msg(db, p.id, f"Project cancelled by the {user.role.value}.")
    await db.commit()
    return project_out(p, user)


@router.post("/projects/{pid}/rating", response_model=ProjectOut)
async def rate(pid: uuid.UUID, body: RatingIn, user: User = Depends(customer_only),
               db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user, lock=True)
    require_status(p, Status.finished)
    if p.rated:
        raise HTTPException(409, "You already rated this project")
    dev = (await db.execute(select(User).where(User.id == p.dev_id).with_for_update())).scalar_one()
    dev.rating = (dev.rating * dev.rating_count + body.rating) / (dev.rating_count + 1)
    dev.rating_count += 1
    p.rated = body.rating
    await db.commit()
    return project_out(p, user)


@router.post("/history/clear", status_code=204)
async def clear_history(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """'Clear history': hide closed projects for THIS user only; the other party still sees them."""
    is_c = user.role == Role.customer
    col = Project.customer_id if is_c else Project.dev_id
    flag = {"hidden_customer": True} if is_c else {"hidden_developer": True}
    await db.execute(update(Project).where(col == user.id, Project.status.notin_(LIVE)).values(**flag))
    await db.commit()

"""API shapes. JSON is camelCase so it lines up with the objects the frontend already uses
(advancePaid, confirmC, ratingCount, ...)."""
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from .models import AttKind, Category, ReportKind, Role, Sender, Status


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# ---------- users ----------
class DeveloperCard(Camel):
    id: uuid.UUID
    name: str
    bio: str
    category: Category | None
    rate: float
    available: bool
    rating: float
    rating_count: int


class Me(DeveloperCard):
    role: Role
    email: str
    phone: str
    company: str
    picture: str | None
    created_at: datetime


class ProfileUpdate(Camel):
    name: str | None = Field(None, min_length=2, max_length=120)
    phone: str | None = Field(None, max_length=40)
    company: str | None = Field(None, max_length=200)  # customers only
    bio: str | None = Field(None, max_length=2000)  # developers only
    rate: float | None = Field(None, gt=0, le=10_000_000)  # developers only
    available: bool | None = None  # developers only


class Counterpart(Camel):
    id: uuid.UUID
    name: str
    email: str | None = None  # only shown to developers (the frontend shows customer email to them)


# ---------- analysis ----------
class VagueItem(Camel):
    item: str
    issue: str


class QuestionItem(Camel):
    about: str
    question: str


class AnalysisData(Camel):
    confirmed: list[str]
    vague: list[VagueItem]
    missing: list[str]
    conflicts: list[str]
    questions: list[QuestionItem]
    complete: bool
    summary: str
    brief: str


class AnalysisOut(Camel):
    ts: datetime
    n: int  # number of non-system messages analysed (frontend uses it for "N new messages")
    data: AnalysisData


# ---------- projects ----------
class Hidden(Camel):
    customer: bool
    developer: bool


class ProjectOut(Camel):
    id: uuid.UUID
    customer_id: uuid.UUID
    dev_id: uuid.UUID
    name: str
    desc: str
    amount: float
    status: Status
    advance_paid: bool
    remaining_paid: bool
    confirm_c: bool
    confirm_d: bool
    advance_confirmed: bool = False
    advance_paid_at: datetime | None = None
    advance_txn: str = ""
    remaining_paid_at: datetime | None = None
    remaining_txn: str = ""
    delivered_at: datetime | None = None
    deliverable: str
    brief: str  # developers only (empty for customers)
    analysis: dict | None  # developers only
    rated: int | None
    completed_at: datetime | None
    created: datetime
    hidden: Hidden
    other: Counterpart


class PayIn(Camel):
    """Simulated payment. The method is only shown in the receipt; no money moves."""
    method: Literal["card", "upi", "netbanking"] = "card"


class ProjectCreate(Camel):
    dev_id: uuid.UUID


class ProjectUpdate(Camel):
    name: str | None = Field(None, min_length=1, max_length=200)
    desc: str | None = Field(None, max_length=2000)


class AmountIn(Camel):
    amount: float = Field(gt=0, le=10_000_000)


class DeliverIn(Camel):
    text: str = Field(min_length=3, max_length=4000)


class RatingIn(Camel):
    rating: int = Field(ge=1, le=5)


# ---------- messages ----------
class AttachmentOut(Camel):
    fid: uuid.UUID  # same name the frontend uses (att.fid)
    kind: AttKind
    name: str
    url: str  # /api/v1/attachments/{fid} -> authenticated redirect to a signed Cloudinary URL
    size: int
    blank: bool = False


class MessageIn(Camel):
    text: str = Field(min_length=1, max_length=4000)


class MessageOut(Camel):
    id: uuid.UUID
    pid: uuid.UUID
    from_: Sender = Field(alias="from")
    text: str
    att: AttachmentOut | None
    ts: datetime


# ---------- reports ----------
class ReportIn(Camel):
    kind: ReportKind
    topic: str = Field(min_length=1, max_length=120)
    text: str = Field(min_length=10, max_length=4000)  # frontend: at least 10 characters
    project_id: uuid.UUID | None = None


class ReportOut(Camel):
    id: uuid.UUID
    user_id: uuid.UUID
    role: Role
    kind: ReportKind
    topic: str
    text: str
    extra: str
    ts: datetime = Field(validation_alias="created_at")


HistoryGroup = Literal["all", "ongoing", "completed", "cancelled"]

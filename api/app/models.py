"""Database schema. Mirrors the objects the frontend keeps in localStorage:
users, projects, messages (+ attachments), reports."""
import enum
import json
import uuid
from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class JSONObject(sa.types.TypeDecorator):
    """JSON(B) column holding a dict. Tolerates legacy rows where the object was stored as a JSON *string*
    (double-encoded, or a text column): they are decoded on read, and only dicts can be written."""

    impl = sa.JSON
    cache_ok = True

    def load_dialect_impl(self, dialect):
        return dialect.type_descriptor(JSONB() if dialect.name == "postgresql" else sa.JSON())

    def process_bind_param(self, value, dialect):
        if isinstance(value, str):
            value = json.loads(value)
        if value is not None and not isinstance(value, dict):
            raise TypeError(f"JSONObject expects a dict, got {type(value).__name__}")
        return value

    def process_result_value(self, value, dialect):
        for _ in range(3):  # unwrap double/triple-encoded values
            if not isinstance(value, str):
                break
            try:
                value = json.loads(value)
            except ValueError:
                return None
        return value if isinstance(value, dict) else None


JSON_T = JSONObject()


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Role(str, enum.Enum):
    customer = "customer"
    developer = "developer"


class Category(str, enum.Enum):
    web = "web"
    app = "app"


class Status(str, enum.Enum):
    clarifying = "clarifying"
    ready = "ready"
    ongoing = "ongoing"
    delivered = "delivered"
    finished = "finished"
    cancelled = "cancelled"


LIVE = (Status.clarifying, Status.ready, Status.ongoing, Status.delivered)


class Sender(str, enum.Enum):
    customer = "customer"
    developer = "developer"
    system = "system"


class AttKind(str, enum.Enum):
    file = "file"
    draw = "draw"


class ReportKind(str, enum.Enum):
    feedback = "feedback"
    issue = "issue"


def enum_col(e: type[enum.Enum]) -> sa.Enum:
    # stored as VARCHAR (no native PG enum) so adding a value never needs a migration
    return sa.Enum(e, native_enum=False, length=20)


def tstamp(**kw) -> sa.DateTime:
    return sa.DateTime(timezone=True, **kw)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, primary_key=True, default=uuid.uuid4)
    role: Mapped[Role] = mapped_column(enum_col(Role))
    name: Mapped[str] = mapped_column(sa.String(120))
    email: Mapped[str] = mapped_column(sa.String(254), unique=True, index=True)  # stored lowercase
    google_sub: Mapped[str | None] = mapped_column(sa.String(64), unique=True)
    picture: Mapped[str | None] = mapped_column(sa.String(500))
    phone: Mapped[str] = mapped_column(sa.String(40), default="")
    company: Mapped[str] = mapped_column(sa.String(200), default="")  # customers
    bio: Mapped[str] = mapped_column(sa.Text, default="")  # developers
    category: Mapped[Category | None] = mapped_column(enum_col(Category))  # developers
    rate: Mapped[float] = mapped_column(sa.Numeric(12, 2), default=0)  # avg project charge (USD)
    available: Mapped[bool] = mapped_column(sa.Boolean, default=True)
    rating: Mapped[float] = mapped_column(sa.Float, default=0)
    rating_count: Mapped[int] = mapped_column(sa.Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(tstamp(), default=utcnow)


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, primary_key=True, default=uuid.uuid4)
    customer_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id"), index=True)
    dev_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(sa.String(200), default="New project")
    desc: Mapped[str] = mapped_column("description", sa.Text, default="")
    amount: Mapped[float] = mapped_column(sa.Numeric(12, 2), default=0)
    status: Mapped[Status] = mapped_column(enum_col(Status), default=Status.clarifying, index=True)
    advance_paid: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    remaining_paid: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    confirm_c: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    confirm_d: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    deliverable: Mapped[str] = mapped_column(sa.Text, default="")
    brief: Mapped[str] = mapped_column(sa.Text, default="")
    analysis: Mapped[dict | None] = mapped_column(JSON_T)  # {"ts": iso, "n": int, "data": {...}}
    rated: Mapped[int | None] = mapped_column(sa.Integer)
    completed_at: Mapped[datetime | None] = mapped_column(tstamp())
    created_at: Mapped[datetime] = mapped_column(tstamp(), default=utcnow)
    hidden_customer: Mapped[bool] = mapped_column(sa.Boolean, default=False)
    hidden_developer: Mapped[bool] = mapped_column(sa.Boolean, default=False)

    customer: Mapped[User] = relationship(foreign_keys=[customer_id], lazy="selectin")
    developer: Mapped[User] = relationship(foreign_keys=[dev_id], lazy="selectin")


class Attachment(Base):
    """A file or drawing the customer sent. The bytes live in Cloudinary (type=authenticated)."""

    __tablename__ = "attachments"

    id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    uploader_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id"))
    kind: Mapped[AttKind] = mapped_column(enum_col(AttKind))
    filename: Mapped[str] = mapped_column(sa.String(255))
    mime: Mapped[str] = mapped_column(sa.String(100))
    size_bytes: Mapped[int] = mapped_column(sa.Integer)
    cld_public_id: Mapped[str] = mapped_column(sa.String(300))
    cld_resource_type: Mapped[str] = mapped_column(sa.String(10))  # image | raw
    cld_format: Mapped[str | None] = mapped_column(sa.String(10))  # png for drawings
    is_blank: Mapped[bool] = mapped_column(sa.Boolean, default=False)  # drawing with nothing drawn
    # .md/.pdf text (filled at upload) or the vision model's description of a drawing (filled at first analysis)
    extracted_text: Mapped[str | None] = mapped_column(sa.Text)
    created_at: Mapped[datetime] = mapped_column(tstamp(), default=utcnow)


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("projects.id", ondelete="CASCADE"))
    sender: Mapped[Sender] = mapped_column(enum_col(Sender))
    text: Mapped[str] = mapped_column(sa.Text, default="")
    attachment_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("attachments.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(tstamp(), default=utcnow)

    attachment: Mapped[Attachment | None] = relationship(lazy="selectin")

    __table_args__ = (sa.Index("ix_messages_project_created", "project_id", "created_at"),)


class Report(Base):
    """Contact Us: feedback or issue report."""

    __tablename__ = "reports"

    id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id"), index=True)
    role: Mapped[Role] = mapped_column(enum_col(Role))
    kind: Mapped[ReportKind] = mapped_column(enum_col(ReportKind))
    topic: Mapped[str] = mapped_column(sa.String(120))
    text: Mapped[str] = mapped_column(sa.Text)
    project_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("projects.id", ondelete="SET NULL"))
    extra: Mapped[str] = mapped_column(sa.String(200), default="")  # project name at submit time
    created_at: Mapped[datetime] = mapped_column(tstamp(), default=utcnow)
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .db import get_db
from .models import Role, User

COOKIE = "devhelp_session"
ALGO = "HS256"


def make_token(user_id: uuid.UUID) -> str:
    exp = datetime.now(timezone.utc) + timedelta(days=settings.session_days)
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings.secret_key, algorithm=ALGO)


def set_session(resp: Response, user_id: uuid.UUID) -> None:
    resp.set_cookie(
        COOKIE,
        make_token(user_id),
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",  # blocks cross-site POSTs, which is our CSRF defence
        path="/",
    )


def clear_session(resp: Response) -> None:
    resp.delete_cookie(COOKIE, path="/")


def user_id_from_request(request: Request) -> uuid.UUID | None:
    token = request.cookies.get(COOKIE)
    if not token:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:]
    if not token:
        return None
    try:
        data = jwt.decode(token, settings.secret_key, algorithms=[ALGO])
        return uuid.UUID(data["sub"])
    except (jwt.PyJWTError, ValueError, KeyError):
        return None


async def current_user(request: Request, db: AsyncSession = Depends(get_db)) -> User:
    uid = user_id_from_request(request)
    user = await db.get(User, uid) if uid else None
    if not user:
        raise HTTPException(401, "Not signed in")
    return user


def require_role(role: Role):
    async def dep(user: User = Depends(current_user)) -> User:
        if user.role != role:
            raise HTTPException(403, f"Only a {role.value} can do this")
        return user

    return dep


customer_only = require_role(Role.customer)
developer_only = require_role(Role.developer)

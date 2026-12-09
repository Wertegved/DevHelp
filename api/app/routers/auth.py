"""Google OAuth (OpenID Connect) sign-in / sign-up.

Flow:  /auth/google/login?role=customer&mode=signup  ->  Google  ->  /auth/google/callback  ->  /app
The signup dialog's extra fields (developer category + average charge) travel in the short-lived
OAuth session, because Google can't supply them."""
import html
import logging
from typing import Literal

from authlib.integrations.base_client.errors import OAuthError
from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db import get_db
from ..models import Category, Role, User
from ..security import clear_session, set_session
from ..seed import DEMO_EMAILS

log = logging.getLogger("devhelp.auth")
router = APIRouter(prefix="/auth", tags=["auth"])

oauth = OAuth()
oauth.register(
    name="google",
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_id=settings.google_client_id,
    client_secret=settings.google_client_secret,
    client_kwargs={"scope": "openid email profile"},
)

ERRORS = {
    "not_configured": "Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on this server.",
    "bad_request": "That sign-in request was invalid. Please start again.",
    "session_expired": "Your sign-in session expired. Please start again.",
    "google_failed": "Google sign-in failed. Please try again.",
    "email_unverified": "Your Google email address is not verified.",
    "no_account": "No account exists for this Google address. Use sign up first.",
    "exists": "An account with this email already exists. Use sign in instead.",
    "wrong_role": "This email belongs to a different account type. Use the other sign in.",
}


def error_page(code: str, status: int = 400) -> HTMLResponse:
    msg = html.escape(ERRORS.get(code, "Sign-in failed."))
    body = (
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>DevHelp sign-in</title><body style=\"font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem\">"
        f'<h1>Sign-in problem</h1><p>{msg}</p><p><a href="/">Back to DevHelp</a></p></body>'
    )
    return HTMLResponse(body, status_code=status)


@router.get("/google/login")
async def google_login(
    request: Request,
    role: Role = Role.customer,
    mode: Literal["signin", "signup"] = "signin",
    category: Category | None = None,  # developer signup only
    rate: float | None = Query(None, gt=0, le=10_000_000),  # developer signup only
):
    if not settings.google_client_id or not settings.google_client_secret:
        return error_page("not_configured", 503)
    if mode == "signup" and role == Role.developer and (category is None or rate is None):
        return error_page("bad_request")
    request.session["flow"] = {
        "role": role.value,
        "mode": mode,
        "category": category.value if category else None,
        "rate": rate,
    }
    return await oauth.google.authorize_redirect(request, f"{settings.base_url}/auth/google/callback")


@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)):
    flow = request.session.pop("flow", None)
    if not flow:
        return error_page("session_expired")
    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError:
        log.warning("google token exchange failed", exc_info=True)
        return error_page("google_failed")
    info = token.get("userinfo") or {}
    sub, email = info.get("sub"), (info.get("email") or "").strip().lower()
    if not sub or not email:
        return error_page("google_failed")
    if not info.get("email_verified"):
        return error_page("email_unverified")

    user = (await db.execute(select(User).where(User.google_sub == sub))).scalar_one_or_none()
    if not user:
        user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
    role = Role(flow["role"])

    if flow["mode"] == "signin":
        if not user:
            return error_page("no_account")
        if user.role != role:
            return error_page("wrong_role")
    else:
        if user:
            return error_page("exists")
        user = User(
            role=role,
            name=(info.get("name") or email.split("@")[0])[:120],
            email=email,
            google_sub=sub,
            picture=info.get("picture"),
        )
        if role == Role.developer:
            user.category = Category(flow["category"])
            user.rate = flow["rate"]
        db.add(user)

    if not user.google_sub:  # first Google login for a pre-existing (e.g. seeded) row
        user.google_sub = sub
    if info.get("picture"):
        user.picture = info["picture"]
    await db.commit()

    target = f"{settings.frontend_url.rstrip('/')}/app" if settings.frontend_url else "/app"
    resp = RedirectResponse(target, status_code=303)
    set_session(resp, user.id)
    return resp


@router.post("/logout", status_code=204)
async def logout():
    resp = Response(status_code=204)
    clear_session(resp)
    return resp


@router.post("/demo/{key}")
async def demo_login(key: str, db: AsyncSession = Depends(get_db)):
    """Local demo only (ENABLE_DEMO=true). Keys match the frontend's demo buttons: c1, c2, d1..d6."""
    if not settings.enable_demo or key not in DEMO_EMAILS:
        raise HTTPException(404, "Not found")
    user = (await db.execute(select(User).where(User.email == DEMO_EMAILS[key]))).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Demo data not seeded")
    resp = Response(status_code=204)
    set_session(resp, user.id)
    return resp

"""Clean URLs for the static frontend. The frontend files themselves are not touched.

  /                -> index.html          /app           -> app.html (needs a session cookie, else back to /)
  /app/home|chat|contact|history|profile -> /app#<page>   (the app already routes on the hash)
  /index.html, /app.html -> redirect to the clean URL (so the frontend's hard-coded links still work)
"""
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, RedirectResponse

from ..config import settings
from ..security import user_id_from_request

FE = Path(settings.frontend_dir).resolve()
NAV = {"home", "chat", "contact", "history", "profile"}
router = APIRouter(include_in_schema=False)


@router.get("/")
async def landing():
    return FileResponse(FE / "index.html")


@router.get("/app")
async def app_shell(request: Request):
    if settings.protect_app and not user_id_from_request(request):
        return RedirectResponse("/", status_code=303)
    return FileResponse(FE / "app.html", headers={"Cache-Control": "no-store"})


@router.get("/app/{page}")
async def app_section(page: str):
    if page not in NAV:
        raise HTTPException(404, "Not found")
    return RedirectResponse(f"/app#{page}", status_code=307)


@router.get("/index.html")
async def old_index():
    return RedirectResponse("/", status_code=308)


@router.get("/app.html")
async def old_app():
    return RedirectResponse("/app", status_code=308)

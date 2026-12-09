import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import RequestResponseEndpoint
from starlette.middleware.sessions import SessionMiddleware

from .config import settings
from .db import Base, SessionLocal, engine, migrate
from .routers import analysis, auth, messages, pages, projects, reports, users
from .seed import seed_demo
from .services import ai, cloud

log = logging.getLogger("devhelp")
logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.secret_key == "change-me":
        log.warning("SECRET_KEY is the default. Set a long random value before deploying.")
    if settings.enable_demo:
        log.warning("ENABLE_DEMO is on: demo accounts can be logged into without Google. Local use only.")
    cloud.configure()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)  # swap for Alembic once the schema starts changing
        await conn.run_sync(migrate)  # adds columns introduced after the first deploy
    if settings.enable_demo:
        async with SessionLocal() as db:
            await seed_demo(db)
    yield
    await ai.close()
    await engine.dispose()


app = FastAPI(title="DevHelp API", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json",
              redoc_url=None)

# short-lived cookie that only carries the OAuth state/flow between /auth/google/login and the callback
app.add_middleware(SessionMiddleware, secret_key=settings.secret_key, session_cookie="devhelp_oauth",
                   max_age=600, same_site="lax", https_only=settings.cookie_secure)
if settings.allow_origins:
    app.add_middleware(CORSMiddleware, allow_origins=settings.allow_origins, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])




@app.middleware("http")
async def validate_mutation_origin(
    request: Request, call_next: RequestResponseEndpoint
) -> Response:
    if settings.allow_origins and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin and origin not in settings.allow_origins:
            return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
    return await call_next(request)


for r in (auth.router, users.router, projects.router, messages.router, analysis.router, reports.router):
    app.include_router(r)


@app.get("/healthz", include_in_schema=False)
async def healthz():
    return {"ok": True}


FE = Path(settings.frontend_dir).resolve()
if (FE / "index.html").exists():
    app.include_router(pages.router)
    for sub in ("css", "js"):
        if (FE / sub).is_dir():
            app.mount(f"/{sub}", StaticFiles(directory=FE / sub), name=sub)
else:
    log.warning("Frontend not found at %s: serving the API only", FE)

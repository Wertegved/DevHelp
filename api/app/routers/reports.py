from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..helpers import get_project
from ..models import Report, User
from ..schemas import ReportIn, ReportOut
from ..security import current_user

router = APIRouter(prefix="/api/v1", tags=["contact"])


@router.get("/reports", response_model=list[ReportOut])
async def my_reports(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    q = select(Report).where(Report.user_id == user.id).order_by(Report.created_at.desc())
    return (await db.execute(q)).scalars().all()


@router.post("/reports", response_model=ReportOut, status_code=201)
async def create_report(body: ReportIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    extra = ""
    if body.project_id:
        extra = (await get_project(db, body.project_id, user)).name  # 404 if not their project
    r = Report(user_id=user.id, role=user.role, kind=body.kind, topic=body.topic.strip(),
               text=body.text.strip(), project_id=body.project_id, extra=extra)
    db.add(r)
    await db.commit()
    return r

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..helpers import get_project
from ..models import Message, User
from ..schemas import AnalysisOut
from ..security import developer_only
from ..services import ai

router = APIRouter(prefix="/api/v1", tags=["analyzer"])
COOLDOWN = timedelta(seconds=10)  # each run costs Groq tokens; stop accidental double-clicks / spam


@router.get("/projects/{pid}/analysis", response_model=AnalysisOut)
async def last_analysis(pid: uuid.UUID, user: User = Depends(developer_only), db: AsyncSession = Depends(get_db)):
    p = await get_project(db, pid, user)
    if not p.analysis:
        raise HTTPException(404, "No analysis yet")
    return p.analysis

@router.post("/projects/{pid}/analysis", response_model=AnalysisOut)
async def run_analysis(
    pid: uuid.UUID,
    user: User = Depends(developer_only),
    db: AsyncSession = Depends(get_db)
):
    p = await get_project(db, pid, user)

    if p.analysis and p.analysis.get("ts"):
        last = datetime.fromisoformat(p.analysis["ts"])

        if last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)

        if datetime.now(timezone.utc) - last < COOLDOWN:
            raise HTTPException(
                429,
                "Please wait a few seconds before analysing again"
            )

    msgs = (
        await db.execute(
            select(Message)
            .where(Message.project_id == pid)
            .order_by(Message.created_at, Message.id)
        )
    ).scalars().all()

    try:
        result = await ai.analyze_project(db, p, list(msgs))
        AnalysisOut.model_validate(result)  # reject a malformed model reply instead of storing it
    except ai.AIError as e:
        raise HTTPException(e.status, str(e))
    except ValidationError:
        raise HTTPException(502, "The analysis model returned an unexpected format. Run it again.")

    p.analysis = result
    p.brief = result["data"]["brief"]

    await db.commit()

    return result
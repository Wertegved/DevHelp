from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..models import Category, Role, User
from ..schemas import DeveloperCard, Me, ProfileUpdate
from ..security import current_user

router = APIRouter(prefix="/api/v1", tags=["users"])


@router.get("/me", response_model=Me)
async def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=Me)
async def update_me(body: ProfileUpdate, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Profile page. Email is deliberately not editable: it is the Google identity."""
    data = body.model_dump(exclude_unset=True)
    allowed = {"name", "phone"} | ({"company"} if user.role == Role.customer else {"bio", "rate", "available"})
    for k, v in data.items():
        if k in allowed and v is not None:
            setattr(user, k, v.strip() if isinstance(v, str) else v)
    await db.commit()
    return user


@router.get("/developers", response_model=list[DeveloperCard])
async def list_developers(
    category: Category,
    sort: Literal["rating", "price", "avail"] = "rating",
    _: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    """Home page for customers: developers of one category, sorted like the frontend."""
    q = select(User).where(User.role == Role.developer, User.category == category)
    order = {
        "rating": (User.rating.desc(), User.rating_count.desc()),
        "price": (User.rate.asc(),),
        "avail": (User.available.desc(), User.rating.desc()),
    }[sort]
    return (await db.execute(q.order_by(*order))).scalars().all()

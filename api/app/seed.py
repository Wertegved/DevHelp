"""Demo data, same people as the frontend's seed(). Only runs when ENABLE_DEMO=true and the DB is empty."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import Category, Message, Project, Role, Sender, Status, User

DEMO_EMAILS = {
    "c1": "customer@demo.dev", "c2": "meera@demo.dev",
    "d1": "developer@demo.dev", "d2": "sana@demo.dev", "d3": "rohan@demo.dev",
    "d4": "kavya@demo.dev", "d5": "devp@demo.dev", "d6": "isha@demo.dev",
}

# key, role, name, category, rate, available, rating, rating_count, bio/company, phone
_PEOPLE = [
    ("c1", Role.customer, "Demo Customer", None, 0, True, 0, 0, "Sunrise Bakery", "+1 555 0101"),
    ("c2", Role.customer, "Meera Rao", None, 0, True, 0, 0, "Rao Studio", ""),
    ("d1", Role.developer, "Demo Developer", Category.web, 1200, True, 4.7, 23, "Full-stack web developer, 6 years of experience.", ""),
    ("d2", Role.developer, "Sana Iqbal", Category.web, 1800, True, 4.9, 41, "Design-led front-end specialist.", ""),
    ("d3", Role.developer, "Rohan Das", Category.web, 800, False, 4.3, 12, "Fast, affordable landing pages.", ""),
    ("d4", Role.developer, "Kavya Nair", Category.app, 2500, True, 4.8, 30, "Cross-platform mobile apps.", ""),
    ("d5", Role.developer, "Dev Patel", Category.app, 2000, True, 4.5, 18, "Android and iOS developer.", ""),
    ("d6", Role.developer, "Isha Roy", Category.app, 1500, False, 4.2, 9, "Mobile apps for small businesses.", ""),
]


async def seed_demo(db: AsyncSession) -> None:
    if (await db.execute(select(func.count()).select_from(User))).scalar_one() > 0:
        return
    now = datetime.now(timezone.utc)
    u: dict[str, User] = {}
    for key, role, name, cat, rate, avail, rating, cnt, text, phone in _PEOPLE:
        u[key] = User(
            role=role, name=name, email=DEMO_EMAILS[key], category=cat, rate=rate, available=avail,
            rating=rating, rating_count=cnt, phone=phone,
            company=text if role == Role.customer else "", bio=text if role == Role.developer else "",
        )
    db.add_all(u.values())
    await db.flush()

    # The scenario from the README: a dark-vs-bright colour conflict for the analyzer to catch.
    p1 = Project(customer_id=u["c1"].id, dev_id=u["d1"].id, name="Bakery website",
                 desc="Website for my bakery.", amount=1200, status=Status.clarifying)
    p3 = Project(customer_id=u["c2"].id, dev_id=u["d1"].id, name="Portfolio site",
                 desc="Photography portfolio with gallery.", amount=900, status=Status.ongoing,
                 advance_paid=True, advance_confirmed=True, advance_txn="DH-ADV-DEMO0001",
                 advance_paid_at=now - timedelta(hours=51))
    db.add_all([p1, p3])
    await db.flush()
    h = lambda n: now - timedelta(hours=n)  # noqa: E731
    C, D = Sender.customer, Sender.developer
    db.add_all([
        Message(project_id=p1.id, sender=C, text="Hi, I need a modern website built quickly.", created_at=h(30)),
        Message(project_id=p1.id, sender=D, text="Happy to help! What is the website for?", created_at=h(29)),
        Message(project_id=p1.id, sender=C, text="It is for my bakery. I want it to look nice and have online ordering. Maybe dark colours?", created_at=h(28)),
        Message(project_id=p1.id, sender=C, text="Actually I would prefer bright and cheerful colours. Budget is flexible.", created_at=h(27)),
        Message(project_id=p3.id, sender=C, text="I need a gallery site for my photos, 5 pages, minimal style.", created_at=h(60)),
        Message(project_id=p3.id, sender=D, text="Great, advance received. Starting now.", created_at=h(50)),
    ])
    await db.commit()

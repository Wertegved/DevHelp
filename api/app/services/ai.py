"""Groq pipeline: (1) Qwen vision describes customer drawings, (2) a text model analyses the whole
conversation + attachments and returns the same JSON shape the frontend analyzer expects."""
import asyncio
import base64
import json
import logging
import re
from datetime import datetime, timezone

import httpx

from ..config import settings
from ..models import AttKind, Attachment, Message, Project, Sender
from . import cloud
from .prompts import ANALYZER_SYSTEM, VISION_SYSTEM

log = logging.getLogger("devhelp.ai")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
ATTACHMENT_CHARS = 8000  # per attachment sent to the model
CONVO_CHARS = 60_000  # hard cap on the whole prompt text

_client: httpx.AsyncClient | None = None


class AIError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


def client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=httpx.Timeout(90, connect=10))
    return _client


async def close() -> None:
    global _client
    if _client:
        await _client.aclose()
        _client = None


async def _chat(payload: dict) -> str:
    if not settings.groq_api_key:
        raise AIError("GROQ_API_KEY is not set on the server", 503)
    headers = {"Authorization": f"Bearer {settings.groq_api_key}"}
    r = None
    for attempt in range(3):
        try:
            r = await client().post(GROQ_URL, json=payload, headers=headers)
        except httpx.HTTPError as e:
            if attempt == 2:
                raise AIError("Could not reach the AI provider") from e
            await asyncio.sleep(1 + attempt)
            continue
        if r.status_code in (429, 500, 502, 503) and attempt < 2:
            try:
                wait = float(r.headers.get("retry-after", 1 + attempt))
            except ValueError:
                wait = 1 + attempt
            await asyncio.sleep(min(wait, 5))
            continue
        break
    if r is None or r.status_code >= 400:
        code = r.status_code if r is not None else 0
        log.error("groq error %s: %s", code, (r.text[:500] if r is not None else ""))
        raise AIError(f"AI request failed ({code})")
    try:
        return r.json()["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, ValueError) as e:
        raise AIError("AI returned an unreadable reply") from e


_THINK = re.compile(r"<think>.*?</think>", re.S)


async def describe_drawing(png: bytes) -> str:
    """Qwen vision: plain-text description of a customer sketch."""
    b64 = base64.b64encode(png).decode()
    text = await _chat(
        {
            "model": settings.groq_vision_model,
            "temperature": 0.1,
            "max_tokens": 700,
            "messages": [
                {"role": "system", "content": VISION_SYSTEM},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Describe this sketch."},
                        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}},
                    ],
                },
            ],
        }
    )
    return _THINK.sub("", text).strip()[:4000]


def _list(x) -> list:
    return x if isinstance(x, list) else []


def _s(x) -> str:
    return x if isinstance(x, str) else ("" if x is None else str(x))


def normalize(d: dict) -> dict:
    """Same tolerance as the frontend's AI.analyze: wrong types become empty, 'complete' needs no conflicts."""
    conflicts = [_s(c) for c in _list(d.get("conflicts"))]
    complete = d.get("complete") is True and not conflicts
    return {
        "confirmed": [_s(c) for c in _list(d.get("confirmed"))],
        "vague": [
            {"item": _s(v.get("item")), "issue": _s(v.get("issue"))}
            for v in _list(d.get("vague"))
            if isinstance(v, dict)
        ],
        "missing": [_s(c) for c in _list(d.get("missing"))],
        "conflicts": conflicts,
        "questions": [
            {"about": _s(q.get("about")), "question": _s(q.get("question"))}
            for q in _list(d.get("questions"))
            if isinstance(q, dict)
        ],
        "complete": complete,
        "summary": _s(d.get("summary")),
        "brief": _s(d.get("brief")) if complete else "",
    }


async def _describe_missing_drawings(db, attachments: list[Attachment]) -> None:
    """Run Qwen on drawings that have not been described yet (cached in attachments.extracted_text)."""
    todo = [a for a in attachments if a.kind == AttKind.draw and not a.is_blank and a.extracted_text is None]
    todo = todo[-settings.max_drawings_per_analysis :]
    sem = asyncio.Semaphore(3)

    async def one(a: Attachment) -> None:
        async with sem:
            try:
                png = await cloud.download(a.cld_public_id, a.cld_resource_type, a.cld_format)
                a.extracted_text = await describe_drawing(png)
            except (AIError, cloud.CloudError) as e:
                log.warning("drawing %s not analysed: %s", a.id, e)

    await asyncio.gather(*(one(a) for a in todo))
    await db.commit()


def build_conversation(messages: list[Message]) -> tuple[str, int]:
    """Frontend-compatible transcript, with attachment/drawing contents appended."""
    lines, blocks, d_no = [], [], 0
    for m in messages:
        line = f"[{m.sender.value.upper()}] {m.text or ''}"
        a = m.attachment
        if a and a.kind == AttKind.draw:
            d_no += 1
            if a.is_blank:
                line += "[sent a blank drawing]"
            elif a.extracted_text:
                line += f"[sent a drawing: see Drawing {d_no}]"
                blocks.append(
                    f"--- Drawing {d_no} (sketch from customer, described by an image model) ---\n"
                    f"{a.extracted_text}"
                )
            else:
                line += "[sent a drawing that could not be analysed]"
        elif a:
            if a.extracted_text:
                line += f"[attached {a.filename}; contents below]"
                blocks.append(
                    f"--- Attachment {a.filename} (from customer) ---\n{a.extracted_text[:ATTACHMENT_CHARS]}"
                )
            else:
                line += f"[attached {a.filename}; no readable text in it]"
        lines.append(line)
    text = "\n".join(lines) + ("\n\n" + "\n\n".join(blocks) if blocks else "")
    return text[:CONVO_CHARS], sum(1 for m in messages if m.sender != Sender.system)


async def analyze_project(db, project: Project, messages: list[Message]) -> dict:
    real = [m for m in messages if m.sender != Sender.system]
    if not any(m.sender == Sender.customer for m in real):
        raise AIError("There are no customer messages to analyse yet", 422)
    await _describe_missing_drawings(db, [m.attachment for m in real if m.attachment])
    convo, n = build_conversation(real)
    raw = await _chat(
        {
            "model": settings.groq_chat_model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": ANALYZER_SYSTEM},
                {"role": "user", "content": f"Project: {project.name}\nConversation:\n{convo}"},
            ],
        }
    )
    try:
        data = json.loads(_THINK.sub("", raw))
        if not isinstance(data, dict):
            raise ValueError
    except ValueError as e:
        raise AIError("AI returned an unreadable reply. Run the analysis again.") from e
    return {"ts": datetime.now(timezone.utc).isoformat(), "n": n, "data": normalize(data)}

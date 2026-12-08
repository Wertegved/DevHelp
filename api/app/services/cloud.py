"""Cloudinary storage. Everything is uploaded with type=authenticated, so a bare URL does not work:
the backend checks the caller is a participant, then redirects to a signed URL."""
import asyncio
import io
import logging
import uuid

import cloudinary
import cloudinary.uploader
import cloudinary.utils
import httpx

from ..config import settings

log = logging.getLogger("devhelp.cloud")
_configured = False


def configure() -> None:
    global _configured
    if settings.cloudinary_cloud_name:
        cloudinary.config(
            cloud_name=settings.cloudinary_cloud_name,
            api_key=settings.cloudinary_api_key,
            api_secret=settings.cloudinary_api_secret,
            secure=True,
        )
        _configured = True


class CloudError(Exception):
    pass


def _require() -> None:
    if not _configured:
        raise CloudError("Cloudinary is not configured")


async def upload(data: bytes, project_id: uuid.UUID, ext: str, resource_type: str) -> dict:
    """resource_type: 'raw' for .md/.pdf (public_id keeps the extension), 'image' for drawings."""
    _require()
    stem = f"{settings.cloudinary_folder}/{project_id}/{uuid.uuid4().hex}"
    public_id = f"{stem}.{ext}" if resource_type == "raw" else stem

    def _go() -> dict:
        return cloudinary.uploader.upload(
            io.BytesIO(data),
            resource_type=resource_type,
            type="authenticated",
            public_id=public_id,
            overwrite=False,
            unique_filename=False,
        )

    try:
        res = await asyncio.to_thread(_go)
    except Exception as e:  # SDK raises cloudinary.exceptions.Error and requests errors
        log.exception("cloudinary upload failed")
        raise CloudError("Upload to storage failed") from e
    return {"public_id": res["public_id"], "resource_type": res["resource_type"], "format": res.get("format")}


def signed_url(public_id: str, resource_type: str, fmt: str | None) -> str:
    _require()
    opts = dict(resource_type=resource_type, type="authenticated", sign_url=True, secure=True)
    if resource_type == "image" and fmt:
        opts["format"] = fmt
    url, _ = cloudinary.utils.cloudinary_url(public_id, **opts)
    return url


async def download(public_id: str, resource_type: str, fmt: str | None) -> bytes:
    url = signed_url(public_id, resource_type, fmt)
    async with httpx.AsyncClient(timeout=30) as c:
        r = await c.get(url)
    if r.status_code != 200:
        raise CloudError(f"Could not fetch file from storage ({r.status_code})")
    return r.content


async def destroy(public_id: str, resource_type: str) -> None:
    """Best-effort cleanup if the DB write fails after a successful upload."""
    if not _configured:
        return
    try:
        await asyncio.to_thread(
            cloudinary.uploader.destroy, public_id, resource_type=resource_type, type="authenticated"
        )
    except Exception:
        log.warning("could not delete orphaned asset %s", public_id)

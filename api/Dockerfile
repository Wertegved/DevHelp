# Build context is the repo root (see docker-compose.yml) so the frontend can be copied in.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv

COPY api/requirements.txt .
RUN pip install -r requirements.txt

COPY api/app ./app
COPY frontend ./frontend

RUN useradd --create-home --uid 10001 app && chown -R app /srv
USER app

ENV FRONTEND_DIR=/srv/frontend
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]

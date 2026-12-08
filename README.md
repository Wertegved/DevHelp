# DevHelp

Frontend-first platform where an AI analyzer helps developers find vague and missing customer requirements.
Vanilla HTML/CSS/JS client (`frontend/`) + FastAPI/Postgres backend (`api/`). The backend serves the frontend from the same origin.

## Structure
- `frontend/` UI. `js/api.js` is the only network layer; `js/store.js` keeps only the theme.
- `api/` FastAPI service (Google OAuth, projects, chat, payments, Groq analysis, Cloudinary files).
- `docker-compose.yml` runs Postgres + the API. `docker-compose.db.yml` runs Postgres only.
- `openapi.json` contract, also live at `/api/docs`.

## Run
1. `cp .env.example .env` and fill in the values (`POSTGRES_PASSWORD`, `SECRET_KEY`, Groq, Cloudinary, Google).
2. `docker compose up --build`
3. Open http://localhost:8000

## Demo accounts (local only)
The demo buttons on the landing page call `POST /auth/demo/{c1|c2|d1..d6}`. The server returns **404 unless `ENABLE_DEMO=true` is in `.env`**
(it is `true` in `.env.example`). Restart the API after changing `.env`. Never enable it in production.
Open the developer demo, then the Bakery website chat, and run the analyzer (it contains a dark vs bright colour conflict).

## Notes
- Data lives in Postgres and files in Cloudinary. The browser keeps only the theme.
- Chat and status refresh by polling every 4 s while the Chat page is visible.
- Fonts load from Google Fonts. Add it to your CSP if you set one.

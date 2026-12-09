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

On localhost, the frontend automatically uses the same-origin Docker API. Deployed pages use the Render API URL configured in `frontend/js/config.js`.

## Demo accounts (local only)
The demo buttons on the landing page call `POST /auth/demo/{c1|c2|d1..d6}`. The server returns **404 unless `ENABLE_DEMO=true` is in `.env`**
(it is `true` in `.env.example`). Restart the API after changing `.env`. Never enable it in production.
Open the developer demo, then the Bakery website chat, and run the analyzer (it contains a dark vs bright colour conflict).

## Payment flow (simulated, no real money moves)
1. Developer sets the amount and marks requirements ready; the customer can pay the 50% advance at any time while clarifying or ready (`POST /projects/{id}/advance`, with a card/UPI/net-banking choice and a receipt).
2. The developer confirms the advance and starts (`POST /projects/{id}/start`). The amount is locked once the advance is paid.
3. The developer declares the work finished and sends it (`POST /projects/{id}/deliver`, with notes or a link).
4. The customer reviews it and pays the remaining 50% (`POST /projects/{id}/pay-remaining`), then both confirm. The project becomes Finished and the customer can rate.
Payments store a reference number and timestamp. New columns are added automatically at startup (`db.py` `migrate`), so an existing PostgreSQL database needs no manual step.

## Notes
- Data lives in Postgres and files in Cloudinary. The browser keeps only the theme.
- Chat and status refresh by polling every 4 s while the Chat page is visible.
- Fonts load from Google Fonts. Add it to your CSP if you set one.

## Render deployment

`render.yaml` defines a Docker API Web Service and a Static Site. Create a Render PostgreSQL database separately, then provide its internal URL as `DATABASE_URL` when Render prompts for it. Use the `postgresql+asyncpg://` scheme.

The Render service names in `render.yaml` set the expected origins. If Render assigns different URLs, update `BASE_URL`, `FRONTEND_URL`, `ALLOW_ORIGINS`, and the deployed API URL in `frontend/js/config.js` to match. Add `<BASE_URL>/auth/google/callback` to the Google OAuth client's authorized redirect URIs.

Set `GROQ_API_KEY` on the API Web Service to enable analysis. Google sign-in requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the API, plus a Google OAuth Web client with `<BASE_URL>/auth/google/callback` registered as an authorized redirect URI. Set both variables in local `.env` or the Render API service; never put the secret in frontend code. File uploads require the Cloudinary credentials. Keep `ENABLE_DEMO=false` on a public deployment.

The default `onrender.com` origins may be treated as third-party cookies by browsers. The API uses `SameSite=None; Secure` and credentialed CORS for this setup, but browser privacy settings can still block sessions. A custom domain for both services is more reliable.

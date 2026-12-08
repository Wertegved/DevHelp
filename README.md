# DevHelp frontend

Vanilla HTML, CSS and JavaScript client for the FastAPI backend (`api/`). Implements `FRONTEND_CHANGES.md`.

- `frontend/` is served by FastAPI at `/` (landing) and `/app` (dashboards).
- `js/api.js` is the only network layer (`/api/v1/*`, `/auth/*`, cookie session, 401 redirects to `/`).
- `js/store.js` keeps only the theme in localStorage. `js/ui.js` holds icons, logo and avatars. Groq, Cloudinary and Google sit behind the server.
- Chat and status refresh by polling every 4 s while the Chat page is visible.
- Demo buttons appear only on localhost or with `/?demo=1`.

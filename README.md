# DevHelp

Frontend-first (HTML, CSS, vanilla JS) platform where an AI analyzer helps developers find vague and missing customer requirements.

## Structure
- `frontend/` the whole app. Open `index.html` (or serve the folder).
- `backend/` optional ~30-line Node proxy that hides the Groq key and serves the frontend.

## Run
- Frontend only: `cd frontend && python3 -m http.server 8000`, open http://localhost:8000
- With proxy: `cd backend && GROQ_API_KEY=your_key node server.js`, open http://localhost:8787, then in a developer chat open **AI analyzer > Analyzer settings** and set Proxy URL to `http://localhost:8787/api/chat`.

## Demo accounts
Use the demo buttons on the landing page, or sign in: customer@demo.dev / developer@demo.dev, password `demo123`.
Try the developer demo, open the Bakery website chat and run the analyzer (it contains a dark vs bright colour conflict).

## Groq key security
A key typed into the analyzer settings is stored in localStorage, readable by anyone using that browser. Fine for a local demo, not for public deployment. For public use run `backend/` and use the proxy URL (restrict `ALLOW_ORIGIN`).

## Storage
`localStorage` holds app data (key `devhelp_state_v1`), session and theme. `IndexedDB` (`devhelp_files`) holds uploaded .md/.pdf files and drawings. Demo data is seeded only when no saved data exists. Reset demo data is on the Profile page.

## Known limits
Data is per browser. The analyzer reads .md attachment text and messages, not PDF text or drawing pixels. Auth is simulated (plain-text passwords in localStorage).

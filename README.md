# CF Games Open — Community Cup

Multi-tenant Ionic Angular PWA + FastAPI backend for affiliate Community Cups on `*.cfgames.site`.

## Stack

| Layer | Choice |
|-------|--------|
| Frontend | Ionic Angular standalone (Angular 22 / Ionic 9), PWA + SSR prerender |
| Icons | ionicons 8 |
| Auth | Firebase Auth (`@angular/fire`) + custom claims |
| API client | `ng-openapi-gen` → `frontend/src/app/api/` |
| Backend | FastAPI + SQLAlchemy 2 async + SQLite |
| Edge | nginx + Let’s Encrypt (certbot) |
| Deploy | Docker Compose on DigitalOcean; `scripts/deploy.sh` |

## Layout

```
frontend/   # Ionic Angular SPA/PWA (output: www/)
backend/    # FastAPI + SQLite
nginx/      # TLS + static + /api/ proxy
scripts/    # deploy, SSL, DB backup/sync
```

## Local development

```bash
# Backend
cd backend
uv sync --group dev
# ensure .env and firebase_service_account_key.json exist
uv run fastapi run app/main.py --port 8000

# Frontend
cd frontend
npm ci
npm start   # http://localhost:4200 — apiBaseUrl → localhost:8000
```

Regenerate OpenAPI client (backend must be running):

```bash
cd frontend
npx ng-openapi-gen
```

Production frontend build (SSR + static prerender):

```bash
cd frontend
npm run build   # writes www/ + ensure-www-index.js
```

## Tenants

Subdomains (nginx): `cfmf`, `enduro`, `itcf`, `9one`, `kaali`, `blackfire`.  
Affiliate config lives in `frontend/src/app/config/app.config.ts`.

## Ops

- `scripts/deploy.sh` — pull the branch on the droplet, build the backend and frontend images while the site stays up, then replace the containers
- `scripts/backup-db.sh` / `scripts/sync-db.sh` — SQLite backup and push/pull
- `scripts/init-ssl.sh` / `scripts/renew-ssl.sh` — Let’s Encrypt

See [UPGRADE_NOTES.md](UPGRADE_NOTES.md) for the Deccan Throwdown parity upgrade status.

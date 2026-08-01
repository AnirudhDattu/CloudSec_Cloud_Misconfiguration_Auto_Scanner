# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Azure CSPM-lite scanner. Detects misconfigurations (public storage blobs, open NSG rules, exposed VMs, unencrypted resources, missing tags, key vault/app-service issues) across an Azure subscription, persists findings to SQLite, and surfaces them through a React/Vite frontend (`frontend/`) backed by a Flask JSON API.

## Commands

```bash
# Backend setup
python -m venv venv
venv\Scripts\activate          # Windows
pip install -r requirements.txt
cp .env.example .env           # then fill in AZURE_CLIENT_ID/SECRET/TENANT_ID/SUBSCRIPTION_ID

# Run backend
python server.py               # Flask API, port 5000 — what the frontend talks to
python run_scan.py             # full CLI scan (all checks), prints report to stdout
python run_nsg_scan.py         # NSG-only CLI scan

# Frontend
cd frontend
npm install
npm run dev                    # Vite dev server, defaults to http://localhost:3000 (3001/3002... if taken)

# Lint/format (no config files exist yet — these run with pure defaults)
black .
flake8 .
```

There is **no test suite** in this repo (no `tests/`, no pytest config) despite CONTRIBUTING.md documenting an intended `pytest`/`tests/unit/`/`tests/integration/` workflow — treat those instructions as aspirational, not current state. `requirements.txt` is UTF-16LE encoded; some tools mis-render it as UTF-8.

The frontend defaults to `useMock: true` (built-in sample data, no backend needed) — flip to `REAL BACKEND` in its Settings page, pointing `apiUrl` at `server.py` (defaults to `http://localhost:5000/api`, matching out of the box). Its "AI Analyst" page runs against Gemini via `@google/genai` if a `GEMINI_API_KEY`/`API_KEY` env var is set; otherwise it falls back to a local canned-response simulator (`frontend/components/AIChat.tsx`) rather than failing.

## Architecture

**Two independent scan entry points share the same SQLite DB and `db/dao.py`, but run different scan sets — they are not interchangeable:**

- `run_scan.py` — the "full" scanner (`run()`, run_scan.py:64). Covers storage public-blob + encryption + network rules, VM public-IP/boot-diagnostics/IP-forwarding/multiple-public-IP, NSG, resource tags (aggregated across all inventoried resource types), app-service secrets, function apps, and key vaults. Every optional check import is wrapped in try/except with a no-op stub fallback, so it degrades gracefully if a check module is missing/broken — follow this pattern when wiring in a new check.
- `server.py` — standalone Flask API, the only backend the frontend talks to. Reimplements JSON endpoints (`/api/findings`, `/api/runs`, `/api/trend`, `/api/report`, `/api/scan`), remapping DAO field names to a different contract (e.g. `title` → `description`). `/api/scan` calls `run_scan.run()` synchronously — a comment in the file flags this should be backgrounded in production but isn't.

There used to be a third entry point, `app.py` (a Streamlit UI with its own narrower `run_all_checks()` scan), removed in favor of the `frontend/` app. If you see references to it in old docs/comments, they're stale.

### Frontend (`frontend/`)

React + Vite + TypeScript + Tailwind (via CDN, configured inline in `index.html`) + Recharts, originally built in Google AI Studio. HashRouter-based SPA — routes: `/`, `/dashboard`, `/findings`, `/reports`, `/chat` (AI Analyst), `/settings`, `/api-docs`, `/profile`.

- `services/api.ts` — single client for all backend calls, gated by a `useMock` flag persisted to `localStorage` (`sentinel_scout_config`). When mock, reads from `services/mockData.ts` with a simulated delay instead of hitting the network. `apiUrl` defaults to `http://localhost:5000/api`.
- `components/Settings.tsx` — toggles `useMock` / `apiUrl`, the only place data-source config is changed.
- `components/AIChat.tsx` — real Gemini tool-calling chat when `process.env.API_KEY` is set (injected by `vite.config.ts` from `GEMINI_API_KEY`); otherwise runs `runDemoResponse()`, a local keyword-matched simulator (scan/SQL/navigation intents) that caches its generated SQL-findings data in a ref for the session.
- `components/Dashboard.tsx` — derives service breakdown, top-affected-resources, and a cloud-accounts table client-side from `Finding.resource_id` (parses ARM-style `/subscriptions/{id}/resourceGroups/{name}/...` paths where present).
- `components/Reports.tsx` — client-rendered report viewer/modal built from whatever findings are in scope; no server-side PDF involved despite `reports/generate_report.py` existing on the backend for `/api/report`.

If you're adding a new scan check, decide whether it needs its own entry in `run_scan.py`'s `run()` — there's no second scan path to keep in sync with anymore.

### Scanner check module convention

Every `scanner/check_*.py` module is a plain function returning `List[Dict]` findings. Two shapes coexist:

- **Post-processing form** (e.g. `checks_azure.py`) — takes already-fetched inventory data as input (from `scanner/inventory.py` / `inventory_extensions.py`).
- **Self-contained form** (e.g. `check_nsg.py`) — authenticates, fetches, and checks in one function call, no inventory dependency.

Finding dict shape (consistent across modules):
```python
{
    "rule_id": "AZ-Storage-PublicBlob-001",
    "service": "StorageAccount",
    "resource_id": sa.get("id"),
    "resource_name": sa.get("name"),      # not always present
    "resource_group": sa.get("resource_group"),  # not always present
    "title": "Storage account allows public blob access",
    "severity": "High",                    # High | Medium | Low (no Critical/Informational is ever actually set)
    "evidence": {...},                     # dict, JSON-serialized before DB storage
    "remediation": ["...", "..."],         # list of strings, JSON-serialized before DB storage
}
```

Rule IDs are inconsistent across the codebase — two conventions coexist: verbose hyphenated (`AZ-Storage-PublicBlob-001`, `AZ-VM-PUBIP-001`) and terse alphanumeric (`AZAS001`, `AZKV002`, `AZST001`). Prefer the hyphenated `AZ-<Service>-<Issue>-NNN` form for new checks — it's the more common and more readable of the two.

To add a new check: create `scanner/check_<thing>.py` with a `check_<thing>(...)` function following one of the two shapes above, then wire it into `run_scan.py`'s `run()` behind a try/except-guarded import with a stub fallback (matching existing checks), and into `app.py`'s `run_all_checks()` if it should also run from the UI's quick-scan button.

### Inventory layer

Two different auth patterns coexist in `scanner/`:

- `inventory.py` — `ClientSecretCredential` (explicit service-principal auth via `.env` creds), raises if `scanner/utils.py`'s `creds_ok()` is false.
- `inventory_extensions.py` — `DefaultAzureCredential`, wraps Azure SDK imports in try/except (`AZURE_SDK_AVAILABLE`), and every `list_*` function returns `[]` on any failure instead of raising, "so run_scan stays robust." Ships `_mock()` twins (`list_key_vaults_mock()`, `list_app_services_mock()`) for local testing without live Azure creds.

New inventory functions should follow the `inventory_extensions.py` pattern (fail soft, return `[]`) since that's what keeps `run_scan.py` resilient. Return dicts with at least `id`, `name`, `properties`, ideally `resource_group`.

`scanner/utils.py` is the single source of config truth — loads `.env` via `load_dotenv()` at import time, exposes `AZURE_CLIENT_ID/SECRET/TENANT_ID/SUBSCRIPTION_ID`, `DB_PATH` (default `./scanner_azure.db`), and `creds_ok()`.

### Data layer (`db/`)

`db/models.py` — SQLAlchemy models: `Run` (id, started_at, finished_at, status) and `Finding` (id, run_id FK, rule_id, service, resource_id, title, severity, evidence, remediation — evidence/remediation stored as JSON text). `init_db()` creates tables; engine is `sqlite:///{DB_PATH}` with `check_same_thread=False`.

`db/dao.py` — calls `init_db()` at import time. Each function opens/closes its own session (no shared session/context manager): `start_run()`, `save_findings(run_id, findings)`, `finish_run(run_id)`, `get_all_findings()`, `get_findings_by_run(run_id)`, `get_all_runs()`, `get_findings_trend()`. Note `get_all_findings()`/`get_findings_by_run()` do not select `resource_name`/`resource_group` even though check modules produce them.

### Reports

`reports/generate_report.py` renders `reports/template.html` (Jinja2) and converts to PDF via `pdfkit` (`pdfkit` itself requires `wkhtmltopdf` on PATH to actually render). Output goes to `reports/exports/`. Invoked from `server.py`'s `/api/report`. The frontend's own Reports page renders its own report view client-side and doesn't call this endpoint for the "View" action — only relevant if you're driving `/api/report` directly.

## Conventions (from CONTRIBUTING.md)

- Branch naming: `feature/...`, `bugfix/...`, `hotfix/...`, `docs/...`, `refactor/...`, `test/...`
- Commits: Conventional Commits — `<type>[optional scope]: <description>`, types `feat|fix|docs|style|refactor|test|chore`. Example: `feat(scanner): add AWS EC2 instance scanning support`.
- Style: PEP 8, 4-space indent, 88-char lines (Black), `snake_case` functions/vars, `PascalCase` classes, `UPPER_SNAKE_CASE` constants, `_leading_underscore` for private methods. Import order: stdlib → third-party → local.

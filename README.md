# Cloud Misconfiguration Auto Scanner

A CSPM-lite scanner for Azure. It checks a subscription for common misconfigurations — public storage blobs, open NSG rules, exposed VMs, unencrypted resources, missing tags, key vault/app-service issues — persists findings to SQLite, and exposes them through a Flask API and a React/Vite frontend.

## How it fits together

```
frontend/ (React/Vite)  --->  server.py (Flask API)  --->  scanner/ + run_scan.py  --->  Azure SDK  --->  Azure subscription
                                     |
                                     v
                              SQLite (db/)
```

- `frontend/` — the web UI. Talks to `server.py` over `/api/*`. Defaults to mock data (`useMock: true` in Settings), so it runs standalone with no backend or Azure credentials.
- `server.py` — Flask API (`/api/findings`, `/api/runs`, `/api/trend`, `/api/scan`, `/api/report`). Backs the frontend, and the only supported way to trigger a scan from the UI.
- `run_scan.py` — the actual scan logic, callable standalone from the CLI or via `server.py`'s `/api/scan`.
- `run_nsg_scan.py` — NSG-only scan, CLI only.
- `db/` — SQLAlchemy models and a small DAO layer over SQLite.
- `scanner/` — individual check modules plus Azure inventory fetching.
- `reports/` — server-side PDF report generation (`pdfkit` + `wkhtmltopdf`).

## Setup

Requires Python 3.8+ (3.12 recommended), Node.js 18+, and an Azure subscription + service principal if you want to scan something real.

```bash
git clone https://github.com/AnirudhDattu/Cloud_Misconfiguration_Auto_Scanner.git
cd Cloud_Misconfiguration_Auto_Scanner

python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux
pip install -r requirements.txt

cp .env.example .env         # fill in AZURE_CLIENT_ID/SECRET/TENANT_ID/SUBSCRIPTION_ID once you have them
```

### Azure service principal (only needed for real scans)

```bash
az login
az ad sp create-for-rbac --name "cloud-scanner-sp" --role "Reader" --scopes "/subscriptions/{subscription-id}"
```

Reader role at subscription or resource-group level is enough for the read-only checks; Storage Account Contributor / Network Contributor are needed if you extend the checks to anything that requires more than read access.

```bash
# .env
AZURE_CLIENT_ID=...
AZURE_CLIENT_SECRET=...
AZURE_TENANT_ID=...
AZURE_SUBSCRIPTION_ID=...
DB_PATH=./scanner_azure.db   # optional, this is the default
```

## Running it

```bash
# terminal 1 — backend, http://localhost:5000
python server.py

# terminal 2 — frontend, http://localhost:3000 (or next free port)
cd frontend
npm install
npm run dev
```

Open whatever URL Vite prints. It starts in mock mode — no backend or credentials needed to look around. To hit real data: Settings page → REAL BACKEND → confirm the API URL matches `server.py` (`http://localhost:5000/api` by default) → trigger a scan from the Dashboard.

The AI Analyst chat page runs against Gemini if `GEMINI_API_KEY` is set in `frontend/.env.local`; otherwise it falls back to a local canned-response simulator instead of failing outright.

CLI, independent of the web stack:

```bash
python run_scan.py       # full scan, all checks
python run_nsg_scan.py   # NSG rules only
```

## Checks implemented

| Rule ID | Check | Severity |
|---|---|---|
| `AZ-Storage-PublicBlob-001` | Storage account allows public blob access | High |
| `AZ-VM-PUBIP-001` | VM has a public IP address | Medium |
| `AZ-NSG-OPEN-001` | NSG rule allows inbound traffic from `0.0.0.0/0` (SSH/RDP/all) | High |

Plus storage encryption/network rules, VM boot-diagnostics/IP-forwarding/multiple-public-IP, resource tagging, app-service secrets, and key vault checks — see `scanner/` for the full list; rule IDs there aren't fully consistent (two naming conventions coexist).

## Configuration reference

| Variable | Required | Description |
|---|---|---|
| `AZURE_CLIENT_ID` | for real scans | Service principal client ID |
| `AZURE_CLIENT_SECRET` | for real scans | Service principal secret |
| `AZURE_TENANT_ID` | for real scans | Azure AD tenant ID |
| `AZURE_SUBSCRIPTION_ID` | for real scans | Target subscription |
| `DB_PATH` | no | SQLite path, defaults to `./scanner_azure.db` |

### Database schema

**Runs**: `id`, `started_at`, `finished_at`, `status`
**Findings**: `id`, `run_id` (FK), `rule_id`, `service`, `resource_id`, `title`, `severity` (High/Medium/Low), `evidence` (JSON), `remediation` (JSON)

## Troubleshooting

**`Error: Azure creds not found in .env`** — `.env` is missing or incomplete; check all four `AZURE_*` variables are set.

**`Insufficient permissions to access resource`** — service principal needs at least Reader on the target subscription/resource group.

**`ModuleNotFoundError: No module named 'flask'`** (or similar) — `pip install -r requirements.txt` in the active venv.

**Frontend shows no data / `Failed to fetch findings`** — either `server.py` isn't running on :5000, or the frontend's Settings still has MOCK DATA selected. Switch to REAL BACKEND and confirm the API URL.

**`database is locked`** — only run one instance of `server.py` / `run_scan.py` against the same SQLite file at a time.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for branch naming, commit conventions, and code style. Note: it documents a `pytest`/`tests/` workflow that doesn't exist in the repo yet — there is currently no test suite.

## License

MIT — see [LICENSE](LICENSE).

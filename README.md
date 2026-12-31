# Human Mesh Studio

An interactive, privacy-first 3D human body mesh deformation and reconstruction studio. Adjust anthropometric measurements in real time or reconstruct a 3D mesh from photos, rendered directly in the browser with React Three Fiber and powered by a containerized FastAPI geometry service.

## Privacy-First Philosophy

- **Ephemeral in-memory processing:** Uploaded photos and derived landmarks are processed strictly in memory during the request lifecycle and discarded immediately once the mesh response is returned.
- **No permanent media storage:** No user images, videos, or body scans are written to disk, logged, or persisted to any database or object store.
- **Client-side landmark extraction:** Pose and silhouette preprocessing with MediaPipe runs locally in the browser whenever possible, minimizing raw media transmission.

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser (Client)"]
        UI["React + Vite + React Three Fiber"]
        MP["MediaPipe Pose / Landmarks"]
        UI <--> MP
    end

    subgraph StaticHost["GitHub Pages"]
        Pages["Static Bundle (frontend/dist)"]
    end

    subgraph ComputeHost["Hugging Face Spaces (Docker, port 7860)"]
        API["FastAPI Service"]
        Engine["Mesh Deformation & Reconstruction Engine"]
        API --> Engine
    end

    Pages -->|Serves SPA| Client
    Client -->|"HTTPS JSON / Multipart (ephemeral in-memory)"| API
```

### Repository Layout

```text
human-mesh-studio/
├── .github/workflows/       # CI, GitHub Pages deploy, and HF Space subtree deploy
├── frontend/                # React + TypeScript + Vite + React Three Fiber + MediaPipe
├── backend/                 # FastAPI + Docker (port 7860) mesh processing service
├── shared/
│   └── measurements.schema.json  # Canonical JSON Schema (draft 2020-12) for body measurements
├── LICENSE                  # Apache License 2.0
└── README.md
```

## API Endpoints

All endpoints are served by the FastAPI backend (port `7860` in Docker / Hugging Face Spaces, `8000` by default in local `uvicorn`).

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Liveness and service readiness check. |
| `POST` | `/api/v1/deform` | Deforms the parametric base mesh from canonical body measurements (`shared/measurements.schema.json`) and returns mesh geometry. |
| `POST` | `/api/v1/reconstruct` | Reconstructs a 3D human mesh from uploaded photo(s) and/or extracted landmarks using ephemeral in-memory processing. |

## Local Development

### Prerequisites

- **Node.js 20+** and `npm`
- **Python 3.11+**

### Frontend (`frontend/`)

```bash
cd frontend
npm ci
npm run dev
```

Quality checks:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Configure the backend URL locally via `frontend/.env.local` (not committed):

```env
VITE_API_URL=http://localhost:8000
```

### Backend (`backend/`)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Quality checks:

```bash
ruff check .
pytest
```

## Deployment & CI/CD

This monorepo ships with three GitHub Actions workflows:

- **CI (`.github/workflows/ci.yml`)**: Runs on every push and pull request to `main` (frontend lint, typecheck, test, build; backend Ruff lint and pytest).
- **GitHub Pages (`.github/workflows/deploy-pages.yml`)**: Deploys `frontend/dist` whenever `frontend/**` changes on `main` (or via manual dispatch).
- **Hugging Face Space (`.github/workflows/deploy-space.yml`)**: Splits and force-pushes the `backend/` subtree to your Hugging Face Space whenever `backend/**` changes on `main` (or via manual dispatch).

### GitHub Repository Configuration Checklist

Configure these under **Settings → Secrets and variables → Actions**:

- **Secrets**
  - `HF_TOKEN`: Hugging Face User Access Token with **write** permission to the target Space.
  - `HF_SPACE_REPO`: Target Hugging Face Space repository slug in `<username>/<space-name>` format.
- **Variables**
  - `VITE_API_URL`: Public HTTPS base URL of the deployed Hugging Face Space (e.g. `https://<username>-<space-name>.hf.space`).

### Hugging Face Space Setup Notes

1. Create a new Space on Hugging Face using the **Docker** SDK (blank template).
2. Ensure the Space is configured to listen on port `7860` (the default Hugging Face Spaces Docker port, matching `backend/Dockerfile`).
3. Enable GitHub Pages in your repository under **Settings → Pages** with **Source: GitHub Actions**.
4. Push to `main` (or trigger the deploy workflows manually via **Actions → Run workflow**) to publish both services.

## License

Licensed under the [Apache License 2.0](LICENSE).

## Contact

- Author: 
- Email: 
- Website: 

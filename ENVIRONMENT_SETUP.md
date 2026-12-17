# MADEASI / MediQueue — Environment Setup Guide

## 1. Required Runtime Tools

- **Java:** JDK 25 (`C:\mediqueue\backend\mvnw.cmd` runs Maven Wrapper 3.10.2)
- **PostgreSQL:** PostgreSQL 17 (`localhost:5432`, database `mediqueue_db`)
- **Node.js & npm:** Node 24+ (for `C:\mediqueue\frontend`)
- **Python:** Python 3 with virtual environment created at `C:\mediqueue\ai-service\.venv`

## 2. Environment Variables (Placeholders Only — Never Commit Real Secrets)

Copy `.env.example` to your local `.env` (git-ignored) and configure:

| Variable | Component | Example Placeholder / Default | Notes |
| :--- | :--- | :--- | :--- |
| `DB_URL` | Backend | `jdbc:postgresql://localhost:5432/mediqueue_db` | PostgreSQL JDBC URL |
| `DB_USERNAME` | Backend | `postgres` | PostgreSQL role |
| `DB_PASSWORD` | Backend | `<set-local-password>` | Required for DB startup & integration tests |
| `JWT_SECRET` | Backend | `<256-bit-base64-secret>` | Must be a strong static secret in production |
| `APP_CORS_ALLOWED_ORIGINS` | Backend | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000` | Comma-separated allowed browser origins; includes both local loopback hostnames used by Vite. |
| `AI_SERVICE_URL` | Backend | `http://localhost:8000` | FastAPI triage microservice URL |
| `VITE_API_BASE_URL` | Frontend | `/api` | Relative REST path proxied by Vite locally and Nginx in Compose; avoids browser-origin CORS mismatches. |

## 3. Initial Local Setup Commands

```powershell
# Python AI Virtual Environment (use standard CPython 3.12; avoid MSYS Python)
cd C:\mediqueue\ai-service
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Frontend Dependencies
cd C:\mediqueue\frontend
npm install
```

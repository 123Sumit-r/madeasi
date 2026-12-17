# MADEASI / MediQueue — Deployment Preparation Guide

> Local Compose verification completed on 17 December 2026. See [Docker verification](DOCKER_VERIFICATION_REPORT.md) for isolated setup and [remaining work](REMAINING_TASKS.md) for production gates.

## 1. Pre-Deployment Configuration Checklist

1. **Secrets & Environment Variables:**
   - Provide `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, and a rotated 256-bit `JWT_SECRET` via environment injection (never commit `.env` or plaintext secrets).
   - Restrict `APP_CORS_ALLOWED_ORIGINS` to your production HTTPS frontend origins.
   - Set `AI_SERVICE_URL` to the internal FastAPI URL (`http://ai-service:8000` inside Docker Compose, or `http://localhost:8000` locally).
   - Set `VITE_API_BASE_URL` cleanly at frontend build time.
2. **Database Schema & Partial Index Migration:**
   - Apply `database/schema/01_madeasi_core_schema.sql` and `database/migrations/02_active_appointment_slot_index.sql` to PostgreSQL before starting the Spring Boot backend (`spring.jpa.hibernate.ddl-auto=validate`).
3. **Health Checks & Logging:**
   - Backend health check: `GET /actuator/health`
   - FastAPI health check: `GET /health`
   - `spring.jpa.open-in-view=false` is enabled and no sensitive credentials or PII are sent in FastAPI payloads (`AiServiceClient`).

## 2. Running Locally Without Docker (4 Terminals)

```powershell
# Terminal 1 — Apply DB schema/migrations (once)
$env:PGPASSWORD = "<your-postgres-password>"
psql -h localhost -p 5432 -U postgres -d mediqueue_db -f C:\mediqueue\database\schema\01_madeasi_core_schema.sql
psql -h localhost -p 5432 -U postgres -d mediqueue_db -f C:\mediqueue\database\migrations\02_active_appointment_slot_index.sql

# Terminal 2 — Python FastAPI AI Microservice (port 8000)
cd C:\mediqueue\ai-service
.\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 3 — Spring Boot Backend (port 8080)
cd C:\mediqueue\backend
$env:DB_PASSWORD = "<your-postgres-password>"
$env:JWT_SECRET = "<your-256-bit-secret>"
$env:AI_SERVICE_URL = "http://localhost:8000"
.\mvnw.cmd spring-boot:run

# Terminal 4 — React Vite Frontend (port 5173)
cd C:\mediqueue\frontend
npm run dev
```

## 3. Running via Docker Compose

Follow the [local demo instructions](README.md#local-docker-desktop) or the [disposable verification procedure](DOCKER_VERIFICATION_REPORT.md). The Compose file binds to loopback only. Keep production credentials and real patient data out of this setup.

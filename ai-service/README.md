# MADEASI AI Service

> Safety: this service provides preliminary routing guidance only. It does not diagnose conditions or prescribe medication. Spring Boot sends no patient identifiers to this service.

## Current capabilities

- `GET /health` and `GET /api/v1/triage/health` health checks.
- `POST /api/v1/triage/assess` validates anonymized symptoms and optional age, duration, severity, and queue inputs.
- Rules-based urgency classification, department routing, preliminary guidance, red-flag messages, and wait-time estimation.
- Structured validation errors for invalid or unexpected fields.

Run tests after installing dependencies:

```bash
python -m unittest discover -s tests -v
```

FastAPI microservice for MADEASI (*MADEASI – Unified Digital Healthcare Platform*) AI workloads. The implemented service provides preliminary symptom triage assistance and wait-time prediction; it does not diagnose conditions or prescribe treatment.

## Structure

```text
ai-service/
├── app/
│   ├── api/
│   │   └── routes/
│   ├── core/
│   ├── schemas/
│   ├── services/
│   └── main.py
├── tests/
├── .env.example
├── requirements.txt
└── README.md
```

## Run Locally

```bash
python -m venv .venv
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

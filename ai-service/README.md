# MADEASI AI Service

FastAPI microservice for MADEASI (*MADEASI – Unified Digital Healthcare Platform*) AI workloads (triage assistance, wait-time prediction, and health record insights).

> **Note:** This directory currently contains the initialized project skeleton without implemented AI features.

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

# MADEASI

**MADEASI – Unified Digital Healthcare Platform**  
*One Identity. Every Health Journey.* (Pronounced: *Ma-Day-Ah-See*)

MADEASI is a final-year B.Tech project designed to unify patient health records across multiple hospitals under a single **Lifetime Digital Health ID**, streamline outpatient queue management, and provide AI-assisted triage and scheduling insights.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite, Tailwind CSS 4, React Router, Lucide React |
| **Backend** | Java 25, Spring Boot 4.2.0, Spring Data JPA, Maven |
| **Database** | PostgreSQL 17.11 |
| **AI Service** | Python, FastAPI, Uvicorn |

---

## Project Structure

```text
MADEASI/
├── frontend/          # React.js + Tailwind CSS web client
├── backend/           # Java Spring Boot REST API service
├── ai-service/        # Python FastAPI microservice for AI workloads
├── database/          # PostgreSQL schema, migrations, seeds, and DB docs
├── documentation/     # System architecture, ER diagrams, and API specs
├── .gitignore         # Git ignore rules for Java, React, Python, and env files
└── README.md          # Project overview and setup instructions
```

---

## Prerequisites

Ensure the following tools are installed before running the services:

- **Node.js** (v18+ recommended) and **npm**
- **Java JDK** (JDK 21+) and **Maven** (or the included `./mvnw` wrapper)
- **Python** (3.10+) and **pip**
- **PostgreSQL** (15+)

---

## Getting Started

> **Verification status:** Application implementation is complete. The latest local verification passed the frontend suite, 89 backend offline tests, and 5 FastAPI tests. Live PostgreSQL integration and authenticated multi-service E2E remain blocked pending database credentials; see `FINAL_VERIFICATION_REPORT.md`.

### 1. Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

### 2. Backend (`backend/`)

```bash
cd backend
# Windows
.\mvnw.cmd spring-boot:run
# macOS / Linux
./mvnw spring-boot:run
```

### 3. AI Service (`ai-service/`)

```bash
cd ai-service
python -m venv .venv

# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

---

## Documentation

- Database guidelines & schema layout: [`database/README.md`](./database/README.md)
- Core PostgreSQL schema review: [`documentation/database-schema-review.md`](./documentation/database-schema-review.md)
- Backend DB & project health audit: [`documentation/backend-database-audit.md`](./documentation/backend-database-audit.md)
- Architecture, diagrams & API docs: [`documentation/README.md`](./documentation/README.md)

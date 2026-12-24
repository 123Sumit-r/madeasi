# MADEASI

The original local app supports [family profile reuse, walk-in identity checks and prescription handoff](docs/day-24/REPORT.md). Apply [migrations 19 through 21](DATABASE_MIGRATION_GUIDE.md) after Day 22.1. Start with `.\start-madeasi.cmd` and use **Reception & queue** in Hospital Administration. See the [hospital workflow and access rules](docs/day-24/WORKFLOW.md).

For V1.2 Day 20, open [Register as Doctor](http://localhost:5173/register/doctor). Confirm your email, then sign in to [resume onboarding](http://localhost:5173/doctor/onboarding). Hospital administrators can invite new doctors from **Doctors Management** after hospital approval. See [setup, verification results and screenshots](docs/day-20/REPORT.md), [migrations 14 and 15](DATABASE_MIGRATION_GUIDE.md) and the [API reference](API_ENDPOINTS.md).

For Day 19, open [Register Your Hospital](http://localhost:5173/register/hospital) in the original local app. See the [hospital onboarding guide, test results and screenshots](docs/day-19/REPORT.md), [local migration 13](DATABASE_MIGRATION_GUIDE.md) and [API reference](API_ENDPOINTS.md).

## Original local application with V1.1 authentication

Run `.\start-madeasi.cmd` from `C:\mediqueue` to start or restart [MADEASI](http://localhost:5173) with Resend for the approved Gmail account. [Local setup and migration 07](LOCAL_AUTHENTICATION.md) cover the original `mediqueue_db` database and explicit test modes. Docker Beta on port 18113 is separate.

**V1.1 development · Days 12–13** — [Setup and local inbox](EMAIL_SERVICE_SETUP_GUIDE.md) · [Resend and mock delivery](RESEND_SETUP_GUIDE.md) · [Password recovery](DAY_12_COMPLETION_REPORT.md) · [Email verification](DAY_13_COMPLETION_REPORT.md) · [Reproduce the checks](AUTHENTICATION_TESTING_GUIDE.md).

Use `node beta/manage.cjs up --accounts` for the [separate Docker beta](http://127.0.0.1:18113) with mock email. Add `--mailpit` to enable the optional [local inbox](http://127.0.0.1:18115). During a supervised Resend session avoid re-running the startup command. See [Day 13 status](DAY_13_COMPLETION_REPORT.md). Use generated accounts and never forward either port. The Day 11 project and V1.0.0 archive are separate. Public activation remains on hold.

**Day 11 · V1.0.0-beta.1** — [Local beta setup](PUBLIC_BETA_SETUP_GUIDE.md) · [Verification and verdicts](DAY_11_COMPLETION_REPORT.md) · [Security gates](BETA_SECURITY_REPORT.md) · [Feedback guide](FEEDBACK_SYSTEM_GUIDE.md). The isolated beta uses synthetic accounts only. External access is off. Existing V1.0.0 instructions below apply to the original local environment.

**MADEASI – Unified Digital Healthcare Platform**  
*One Identity. Every Health Journey.* (Pronounced: *Ma-Day-Ah-See*)

MADEASI is a final-year B.Tech project designed to unify patient health records across multiple hospitals under a single **Lifetime Digital Health ID**, streamline outpatient queue management, and provide AI-assisted triage and scheduling insights.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite, Tailwind CSS 4, React Router, Lucide React |
| **Backend** | Java 25, Spring Boot 4.2.0, Spring Data JPA, Maven |
| **Database** | PostgreSQL 17 (17.12 in Docker) |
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

Direct development uses the following tools. The Compose stack only needs Docker Engine and Compose.

- **Node.js** (24 tested) and **npm**
- **Java JDK** (JDK 25) and **Maven** (or the included `./mvnw` wrapper)
- **Python** (3.10+) and **pip**
- **PostgreSQL** (17 tested)

---

## Getting Started

> **17 December 2026 · Day 10 · V1.0.0 local candidate**
>
> Start with the [Day 10 report](DAY_10_COMPLETION_REPORT.md), [installation instructions](INSTALLATION_GUIDE.md) and [four-role demo](DEMO_GUIDE.md). Use synthetic records only. [Performance](PERFORMANCE_TEST_REPORT.md), [security checks](SECURITY_VERIFICATION_REPORT.md) and [open decisions](REMAINING_TASKS.md) define the release limits.

### Local Docker Desktop

Use the [isolated verification procedure](INSTALLATION_GUIDE.md#b-prepare-an-isolated-verification-run) to replay Day 9 with a disposable environment and the browser test. For a persistent local demo, choose an unused Compose project name and an empty project volume. Check ports 5173 and 8080 first. Copy `.env.example` to an untracked `.env` only if the file is absent. Provide different strong passwords for the initializer and application, and a random signing key of at least 32 bytes. Check for inherited shell variables, especially `DB_PASSWORD` and `DB_URL`, which override file values.

```powershell
docker compose -p madeasi-demo config --quiet
docker compose -p madeasi-demo up -d --build --wait
docker compose -p madeasi-demo ps
```

Open [the local UI](http://127.0.0.1:5173). Nginx proxies `/api/` to Spring Boot. [API health](http://127.0.0.1:8080/actuator/health) is available on loopback. PostgreSQL and FastAPI stay internal. Use `docker compose -p madeasi-demo down` to stop this demo and retain its named data volume. New database roles and initialization scripts run only on a fresh volume. Keep the same settings when reusing it. Only patients can self-register. A system administrator provisions staff accounts.

### Running the services directly

Set up PostgreSQL and supply the connection settings described in [environment setup](ENVIRONMENT_SETUP.md) before starting the backend. Spring Boot validates the schema at startup. Apply [local authentication migration 07](database/migrations/07_local_accounts.sql) before enabling the local profile. Apply the [active appointment slot migration](database/migrations/02_active_appointment_slot_index.sql) to older databases before booking. Keep secrets outside source control.

### 1. Frontend (`frontend/`)

```bash
cd frontend
npm ci
npm run dev
```

### 2. Backend (`backend/`)

On this Windows installation use `.\start-madeasi.cmd` from the project root. It starts all three services. A direct Maven run with the local profile requires explicit backend email settings and will fail if they are missing.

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

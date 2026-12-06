# MADEASI — Backend Database & Project Health Audit

**Audit Scope:** Spring Boot backend configuration (`backend/`), security hygiene (`.gitignore`, `.env.example`), and multi-service project health check (`frontend/`, `backend/`, `ai-service/`, `database/`, `documentation/`).  
**Status:** Completed (No backend source or `application.properties` files were modified during this audit).

---

## 1. Spring Boot Dependency Audit (`backend/pom.xml`)

- **Parent BOM:** `org.springframework.boot:spring-boot-starter-parent` `4.2.0`
- **Java Version:** `25`
- **Group / Artifact:** `com.mediqueue:mediqueue-backend` (`MADEASIBackend`)
- **Configured Dependencies:**
  - `spring-boot-starter-data-jpa` (+ `spring-boot-starter-data-jpa-test`) — **Present**
  - `org.postgresql:postgresql` (`scope: runtime`) — **Present**
  - `spring-boot-starter-webmvc` (+ test starter) — **Present**
  - `spring-boot-starter-validation` (+ test starter) — **Present**
  - `spring-boot-starter-actuator` (+ test starter) — **Present**
- **Duplicate Check:** `0` duplicate dependencies found.
- **Compilation Check (`.\mvnw.cmd -q compile`):** Exited with code `0` (`BACKEND_EXIT=0`).

---

## 2. Database Configuration Audit (`backend/src/main/resources/application.properties`)

Current file contents:

```properties
spring.application.name=MADEASIBackend
server.port=${SERVER_PORT:8080}

# PostgreSQL Configuration (configure via environment variables or local properties)
spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/mediqueue_db}
spring.datasource.username=${DB_USERNAME:postgres}
spring.datasource.password=${DB_PASSWORD:postgres}
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
```

### Configuration & Security Findings

1. **Database URL:**
   - `${DB_URL:jdbc:postgresql://localhost:5432/mediqueue_db}` matches the target PostgreSQL 17 server (`localhost:5432`) and database (`mediqueue_db`).
2. **Environment Variables (`backend/.env.example`):**
   - `backend/.env.example` provides safe placeholder keys: `SERVER_PORT`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD=your_password`, `AI_SERVICE_URL`.
   - No real `backend/.env` file is tracked or present in the repository.
3. **Security Risk — Default Password Fallback:**
   - Line 7 sets `spring.datasource.password=${DB_PASSWORD:postgres}`.
   - Providing `:postgres` as a default fallback inside a Git-tracked file embeds a default credential and allows unintended fallback authentication if `DB_PASSWORD` is unset.
   - **Recommended Change (pending user approval before editing):**
     ```properties
     spring.datasource.password=${DB_PASSWORD}
     ```
     And supply `DB_PASSWORD` via local environment variables or a gitignored `backend/.env` / `application-local.properties`.
4. **Git Ignore Hygiene (`.gitignore` & `backend/.gitignore`):**
   - Root `.gitignore` ignores `.env`, `.env.local`, `.env.*.local`, `*.pem`, `*.key`, `pgdata/`, `*.db`, `*.sqlite`, `*.log`, `target/`, `node_modules/`, and `dist/`.
   - Note: `backend/.gitignore` ignores `target/`, IDE folders, and `HELP.md`, and relies on root `.gitignore` for `.env` exclusions.
5. **Hibernate `spring.jpa.hibernate.ddl-auto=validate` Evaluation:**
   - `validate` instructs Hibernate to verify that database tables and columns match JPA `@Entity` mappings on startup without modifying or dropping schema objects.
   - **Appropriate for Current Stage?** **Yes**, once `database/schema/01_madeasi_core_schema.sql` has been applied to `mediqueue_db`. Because `backend/src/main/java/com/mediqueue/entity/` currently contains only `package-info.java` (no `@Entity` classes yet), Hibernate does not expect entities today, and when entities are added in Day 4, `validate` protects `mediqueue_db` from accidental schema mutation.
   - `spring.jpa.open-in-view=false` is enabled, which is a recommended production best practice.

---

## 3. Multi-Service Project Health Check (Part 4)

| Service / Folder | Verified Command / Inspection | Current Status | Readiness & Missing Items |
| :--- | :--- | :--- | :--- |
| **`frontend/`** | `npm run lint` (`oxlint`: 0 warnings, 0 errors on 12 files); `npm run build` (`vite build`: 2197 modules, 859ms) | **Healthy** | Modular components (`Navbar`, `Footer`, `ServiceCard`, `FeatureCard`), 5 routes (`/`, `/login`, `/register`, `/dashboard`, `*`), `react-router-dom` `^7.18.7`, `lucide-react` `^1.84.0`. `services/`, `context/`, `hooks/`, `utils/` contain `.gitkeep` only (API integration pending). |
| **`backend/`** | `.\mvnw.cmd -q compile` (`BACKEND_EXIT=0`) | **Healthy (Skeleton)** | Maven, JPA, PostgreSQL driver, validation, actuator ready. `config/`, `controller/`, `dto/`, `entity/`, `exception/`, `repository/`, `service/` contain `package-info.java` only; `DB_PASSWORD` fallback hardening recommended; `.env` not created yet. |
| **`ai-service/`** | `python -m py_compile ai-service/app/main.py` (`AI_PY_EXIT=0`) | **Healthy (Skeleton)** | `app/main.py` exposes `/` and `/health`; `api/routes/`, `core/`, `schemas/`, `services/`, `tests/` contain `__init__.py` only; triage/wait-time logic pending. |
| **`database/`** | File inspection | **Schema Created; Live CLI Verification Blocked** | `database/schema/01_madeasi_core_schema.sql` (`14` tables, `12` indexes) reviewed. Live `psql` CLI verification blocked in non-interactive agent terminal (requires interactive password). `migrations/` and `seeds/` contain `.gitkeep` only. |
| **`documentation/`** | File inspection | **Active** | `README.md`, `project-overview.md`, `requirements.md`, `technology-stack.md`, `development-progress.md`, `database-schema-review.md`, `backend-database-audit.md` present. `api/`, `architecture/`, `diagrams/` contain `.gitkeep` only. |

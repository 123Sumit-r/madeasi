# MADEASI — Technology Stack

This document records the exact technologies and versions configured in the **MADEASI** repository, along with the engineering rationale for each choice.

---

## 1. Architecture Summary

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19.3.1`, JavaScript (ES Modules), Vite `8.4.0`, Tailwind CSS `4.3.5`, React Router `7.18.7`, Lucide React `1.84.0`, Oxlint `1.94.0` |
| **Backend** | Java `25` (Temurin OpenJDK `25.0.4.1` LTS), Spring Boot `4.2.0`, Spring WebMVC, Spring Data JPA, Spring Validation, Spring Boot Actuator |
| **Database** | PostgreSQL `17.11` (`org.postgresql:postgresql` JDBC driver) |
| **AI Service** | Python `3.14.2`, FastAPI (`>=0.115.0`), Uvicorn (`>=0.32.0`), Pydantic (`>=2.9.0`), `pydantic-settings` (`>=2.6.0`), `httpx` (`>=0.27.2`), `python-dotenv` (`>=1.0.1`) |
| **Build & Dev Tools** | Apache Maven `3.9.16` / Maven Wrapper `3.10.2`, Node.js `v24.21.0`, npm `11.19.0`, Git `2.49.0`, GitHub |

---

## 2. Frontend Technologies (`frontend/`)

- **React.js (`react` `^19.3.1`, `react-dom` `^19.3.1`):** Component-based UI library well suited for building modular role-specific dashboards (Patient, Doctor, Hospital Admin, Lab Staff) and reusable queue/EHR views.
- **JavaScript (ES Modules):** Standard, approachable language for rapid multi-developer iteration across UI components, hooks, and API client services.
- **Vite (`^8.4.0` with `@vitejs/plugin-react` `^6.3.0`):** Fast modern build tool offering sub-second Hot Module Replacement (HMR) during development and optimized production bundling.
- **Tailwind CSS (`^4.3.5` with `@tailwindcss/vite` `^4.3.5`):** Utility-first styling framework that enforces visual consistency and speeds up responsive UI development without maintaining large custom CSS stylesheets.
- **React Router (`react-router-dom` `^7.18.7`) & Lucide React (`^1.84.0`):** Client-side SPA routing (`/`, `/login`, `/register`, `/dashboard`, `*`) and vector healthcare iconography.
- **Oxlint (`^1.94.0`):** High-speed linter configured in `package.json` (`npm run lint`) to catch common JavaScript and React issues early.

---

## 3. Backend Technologies (`backend/`)

- **Java 25 LTS (`openjdk 25.0.4.1`):** Strongly typed, high-performance enterprise language offering modern language features, compile-time safety, and long-term ecosystem stability.
- **Spring Boot `4.2.0` (`spring-boot-starter-parent`):**
  - `spring-boot-starter-webmvc`: Clean REST API controller layer (`@RestController`) for hospital, queue, Health ID, and clinical endpoints.
  - `spring-boot-starter-data-jpa`: Object-relational mapping (Hibernate/JPA) and repository abstractions for clean database persistence.
  - `spring-boot-starter-validation`: Declarative request payload validation (Jakarta Bean Validation) at API boundaries.
  - `spring-boot-starter-actuator`: Built-in health and operational readiness endpoints for monitoring service status.
- **Apache Maven (`3.9.16` + included `mvnw` / `mvnw.cmd`):** Standardized dependency resolution and reproducible builds across Windows, macOS, and Linux.

---

## 4. Database (`database/`)

- **PostgreSQL `17.11` (with `org.postgresql:postgresql` runtime driver):**
  - **Strong ACID Compliance & Relational Integrity:** Essential for healthcare platforms where MADEASI Lifetime Health IDs, hospital mappings, queue tokens, payments, consents, and medical records require strict transactional consistency.
  - **Rich Indexing & Schema Evolution Support:** Core schema defined in `database/schema/01_madeasi_core_schema.sql` (`14` tables, `12` indexes) targeting `mediqueue_db`, alongside `database/migrations/` for versioned schema evolution.

---

## 5. AI Service (`ai-service/`)

- **Python `3.14.2`:** Industry-standard ecosystem for data processing, NLP/ML experimentation, and healthcare triage modeling.
- **FastAPI (`>=0.115.0`):** High-performance, asynchronous Python web framework with automatic OpenAPI/Swagger documentation (`/docs`), making integration with the Spring Boot backend straightforward and self-documenting.
- **Uvicorn (`>=0.32.0`):** Production-grade ASGI server for running FastAPI concurrently and reloading smoothly in development.
- **Pydantic (`>=2.9.0`) & `pydantic-settings` (`>=2.6.0`):** Strict runtime schema validation for AI request/response payloads and typed environment configuration.
- **`httpx` (`>=0.27.2`) & `python-dotenv` (`>=1.0.1`):** Async/sync HTTP client support for service-to-service communication and local `.env` configuration loading.

---

## 6. Development Tools & Environment Hygiene

- **Git `2.49.0` & GitHub (`https://github.com/123Sumit-r/mediplatform.git`):** Distributed version control initialized at the repository root (`C:\mediqueue`) tracking `frontend`, `backend`, `ai-service`, `database`, and `documentation`.
- **Node.js `v24.21.0` & npm `11.19.0`:** JavaScript runtime and package manager powering the Vite frontend toolchain.
- **Environment Templates (`.env.example`) & Root `.gitignore`:** Keep local credentials, database passwords, virtual environments (`.venv`), `node_modules/`, and `target/` artifacts out of source control.

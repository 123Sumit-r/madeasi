# MADEASI Database Documentation

This directory stores PostgreSQL database artifacts and documentation for **MADEASI** (*MADEASI – Unified Digital Healthcare Platform*).

## Folder Layout

```text
database/
├── schema/         # Core DDL scripts (tables, constraints, indexes)
├── migrations/     # Versioned schema migration scripts (e.g., V1__init.sql)
├── seeds/          # Development and testing seed data scripts
└── README.md       # Database setup and naming conventions
```

## Naming Conventions

- **Tables & Columns:** `snake_case` (e.g., `health_profiles`, `created_at`)
- **Primary Keys:** `id` (UUID or BIGSERIAL depending on entity)
- **Foreign Keys:** `<referenced_table_singular>_id` (e.g., `patient_id`, `hospital_id`)
- **Indexes:** `idx_<table>_<column(s)>`
- **Migrations:** `V<version>__<short_description>.sql`

## Setup Notes

Create a dedicated PostgreSQL database for local development:

```sql
CREATE DATABASE mediqueue_db;
```

Configure connection details in `backend/src/main/resources/application.properties` (or via environment variables).

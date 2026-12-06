# MADEASI — System Requirements Specification

> **Status Note:** This document defines the planned functional, non-functional, role-based, and workflow requirements for **MADEASI** (*MADEASI – Unified Digital Healthcare Platform*). Feature implementation begins in subsequent development phases (Day 2 onward).

---

## 1. Functional Requirements

### 1.1 Authentication & Lifetime Digital Health ID
- **FR-1:** The system shall allow users to register and authenticate securely with role-based permissions (`PATIENT`, `DOCTOR`, `HOSPITAL_ADMIN`, `LAB_STAFF`).
- **FR-2:** Upon patient registration, the system shall generate a unique, immutable **Lifetime Digital Health ID** linked to the patient's profile.
- **FR-3:** Patients shall be able to view and share their Digital Health ID across any hospital registered on the platform.

### 1.2 Multi-Hospital & Resource Management
- **FR-4:** Hospital Admins shall be able to register and manage hospital profiles, clinical departments, and consultation schedules.
- **FR-5:** Hospital Admins shall be able to onboard Doctors and Lab Staff associated with their hospital and assign department memberships.
- **FR-6:** Patients shall be able to search participating hospitals, departments, and available doctors.

### 1.3 Queue & Appointment Management
- **FR-7:** Patients shall be able to book outpatient appointments or request queue tokens for a specific hospital, department, and doctor.
- **FR-8:** The system shall generate sequential, hospital- and department-scoped queue tokens with real-time status tracking (`WAITING`, `IN_CONSULTATION`, `COMPLETED`, `CANCELLED`, `NO_SHOW`).
- **FR-9:** Doctors and Hospital Admins shall be able to advance queue tokens (call next patient, mark consultation started/completed, or handle missed turns).
- **FR-10:** Patients shall be able to monitor their current queue position and estimated wait time.

### 1.4 Clinical Consultations, Prescriptions & Lab Records
- **FR-11:** Doctors shall be able to view a patient's longitudinal medical history across hospitals via their Lifetime Digital Health ID (subject to authorization).
- **FR-12:** Doctors shall be able to record consultation notes, diagnoses, digital prescriptions, and diagnostic lab test orders.
- **FR-13:** Lab Staff shall be able to view pending lab orders, update test status, and upload diagnostic results (or sync automated lab API reports) linked to the patient's MADEASI Lifetime Health ID.

### 1.5 Payments, Emergency Priority, Consent & Notifications
- **FR-14:** Patients shall be able to book paid emergency-priority appointments, complete online payments, view hospital service availability, and submit post-visit feedback/ratings.
- **FR-15:** The system shall support Email and WhatsApp notifications, granular cross-hospital patient consent management (`patient_consents`), and immutable access audit logging (`audit_logs`) for sensitive records.

### 1.6 AI Service Capabilities (`ai-service`)
- **FR-16:** The AI service shall analyze patient-submitted symptoms and return preliminary triage urgency indicators and suggested clinical departments.
- **FR-17:** The AI service shall estimate expected queue wait times based on active queue depth and consultation patterns.
- **FR-18:** The Spring Boot backend shall communicate with the FastAPI AI service over HTTP/REST and gracefully degrade if the AI service is temporarily unavailable.

---

## 2. Non-Functional Requirements

- **NFR-1 (Security & Privacy):** Passwords shall be stored using strong one-way hashing; API endpoints shall enforce authentication and role-based authorization; sensitive environment secrets shall never be committed to version control.
- **NFR-2 (Data Integrity):** Relational constraints, foreign keys, and ACID transactions in PostgreSQL shall guarantee consistent Health ID mapping, token uniqueness, and medical record integrity.
- **NFR-3 (Performance):** Core REST API endpoints (queue lookup, token booking, profile retrieval) should respond within `< 300 ms` under normal academic/demo load; frontend builds shall remain lightweight and responsive.
- **NFR-4 (Availability & Fault Isolation):** Failure or restart of the Python AI service shall not crash core hospital booking and EHR workflows in the Spring Boot backend.
- **NFR-5 (Scalability & Modularity):** Frontend, Backend, AI Service, and Database layers shall remain loosely coupled so each service can be developed, tested, and deployed independently.
- **NFR-6 (Usability):** The React + Tailwind CSS interface shall be clean, mobile-friendly, and intuitive for patients and clinical staff.
- **NFR-7 (Maintainability):** Codebases shall follow consistent package/module conventions (`com.mediqueue.*` in Java, modular `app/` packages in FastAPI, component/service separation in React) with versioned database migrations.

---

## 3. User Roles

| Role | Primary Responsibilities |
| :--- | :--- |
| **Patient** | Registers for a Lifetime Digital Health ID; runs optional AI symptom triage; searches hospitals/doctors; books queue tokens; tracks live wait status; views lifelong cross-hospital consultations, prescriptions, and lab reports. |
| **Doctor** | Views assigned outpatient queue; calls next patient; accesses patient's longitudinal Digital Health ID history; records clinical notes, diagnoses, prescriptions, and lab test orders. |
| **Hospital Admin** | Configures hospital profile, departments, and doctor schedules; manages staff onboarding; monitors live outpatient queues and department throughput. |
| **Lab Staff** | Views diagnostic test requests ordered for their hospital; processes sample/test status; attaches verified lab reports to the patient's Digital Health ID. |

---

## 4. Main System Workflows

### Workflow 1: Patient Onboarding & Lifetime Health ID Issuance
1. Patient submits registration details in the React frontend.
2. Spring Boot backend validates input, creates the user account, and generates a unique **Lifetime Digital Health ID** in PostgreSQL.
3. Patient receives their Health ID for future visits across any onboarded hospital.

### Workflow 2: AI-Assisted Triage & Queue Booking
1. Patient enters symptoms in the booking flow.
2. Backend (or frontend via backend gateway) sends symptom input to the **FastAPI AI service** (`/health` / triage endpoint).
3. AI service returns recommended department and triage priority.
4. Patient confirms a hospital, department, and doctor; Spring Boot allocates a queue token and computes an estimated wait time.

### Workflow 3: Outpatient Consultation & Cross-Hospital Record Access
1. Doctor opens their active queue dashboard and calls the next waiting token.
2. Backend updates token status to `IN_CONSULTATION` and exposes the patient's Lifetime Health ID record summary (prior visits, prescriptions, lab reports from all participating hospitals).
3. Doctor records diagnosis, prescription, and any required lab orders, then marks the consultation `COMPLETED`.

### Workflow 4: Diagnostic Lab Order & Report Fulfillment
1. Lab Staff views pending test orders for their hospital.
2. After processing, Lab Staff uploads the diagnostic findings and marks the order `COMPLETED`.
3. The report becomes immediately visible under the patient's Lifetime Digital Health ID for both the patient and authorized doctors.

# MADEASI — Project Overview

## 1. Project Introduction

**MADEASI** (*MADEASI – Unified Digital Healthcare Platform*, pronounced *Ma-Day-Ah-See*) — **"One Identity. Every Health Journey."** — is a final-year B.Tech software engineering project designed to unify fragmented outpatient healthcare workflows and patient medical histories across multiple hospitals.

The platform combines three core capabilities into a single cohesive architecture:
1. **Lifetime Digital Health ID:** A persistent, patient-centric health identifier that links consultations, prescriptions, and laboratory reports across participating hospitals.
2. **Multi-Hospital Queue & Appointment Management:** Real-time outpatient token allocation, department-level queue tracking, and doctor schedule coordination.
3. **AI-Assisted Healthcare Insights:** A dedicated Python/FastAPI microservice for symptom-based triage guidance, department recommendation, and wait-time estimation.

> **Current Implementation Note:** MADEASI has completed **Day 1** (multi-service skeleton & branding), **Day 2** (React 19 + Vite frontend pages/routing with UI mockups), and **Day 3** relational schema design (`14` PostgreSQL tables in `database/schema/01_madeasi_core_schema.sql`) and backend DB audit. Backend JPA entities, REST APIs, real authentication, and AI triage endpoints are planned for upcoming phases.

---

## 2. Problem Statement

Outpatient healthcare delivery across clinics and multi-specialty hospitals suffers from several recurring operational and data-continuity gaps:

- **Fragmented Medical Records:** Patient histories, diagnostic reports, and prescriptions are locked inside isolated hospital silos. Switching hospitals forces patients to carry physical files or repeat diagnostic tests.
- **Unpredictable Outpatient Wait Times:** Walk-in crowds and static appointment slots create overcrowded waiting areas, poor visibility into live queue status, and uneven doctor utilization.
- **Lack of Pre-Visit Triage:** Patients often book appointments with the wrong clinical department due to limited guidance on symptom severity and specialty mapping.
- **Disconnected Lab & Consultation Workflows:** Manual handoffs between outpatient consultations, diagnostic laboratories, and follow-up visits slow down clinical decision-making.

---

## 3. Proposed Solution

MADEASI addresses these challenges through a decoupled, service-oriented architecture:

- **Unified Patient Identity:** Every patient receives a unique **Lifetime Digital Health ID** upon registration, serving as the single reference key for longitudinal health records across all onboarded hospitals.
- **Multi-Hospital Outpatient Orchestration:** A centralized **Spring Boot** backend manages hospitals, departments, doctors, appointments, live queue tokens, and role-based access control backed by **PostgreSQL**.
- **Dedicated AI Microservice:** A **Python FastAPI** service operates independently of the core transactional API to handle symptom triage scoring, specialty routing suggestions, and dynamic wait-time estimation.
- **Role-Specific Web Interface:** A responsive **React.js + Tailwind CSS** frontend delivers tailored portals for Patients, Doctors, Hospital Admins, and Lab Staff.

---

## 4. Main Objectives

1. Design and issue a portable **Lifetime Digital Health ID** that securely associates a patient's longitudinal medical records across multiple hospitals.
2. Reduce outpatient waiting-room congestion through digital token booking, live queue tracking, and automated status transitions.
3. Assist patients and hospital desks with AI-driven symptom triage, urgency prioritization, and estimated wait-time predictions.
4. Establish clean separation of concerns across the web client (`frontend`), core business/data API (`backend`), relational data store (`database`), and ML/AI microservice (`ai-service`).
5. Enforce secure, role-based access to sensitive clinical and diagnostic data using industry-standard authentication and data validation practices.

---

## 5. Key Planned Features

- **Lifetime Digital Health ID Management:** Patient onboarding, unique Health ID generation, profile management, and longitudinal timeline view.
- **Multi-Hospital & Department Directory:** Onboarding of multiple hospitals, clinical departments, consultation rooms, and doctor availability schedules.
- **Smart Queue & Token System:** Online appointment booking, real-time queue position tracking, token calling, check-in, and consultation completion states.
- **Electronic Health Records (EHR) & Prescriptions:** Structured consultation notes, diagnoses, and digital prescriptions linked to the patient's Health ID.
- **Diagnostic Lab Integration:** Lab test orders created during consultations, manual report uploads, and automated lab API integration linked to the patient's MADEASI Lifetime Health ID.
- **Emergency Priority, Payments & Alerts:** Paid emergency-priority OPD appointments, online payment tracking, hospital service availability, patient consent & audit logging, feedback/ratings, and Email/WhatsApp notifications.
- **AI Triage & Wait-Time Estimation:** Pre-visit symptom intake analysis, recommended department/urgency level, and queue delay forecasting.
- **Role-Based Dashboards:** Dedicated workflows for Patients, Doctors, Hospital Admins, and Lab Staff.

---

## 6. Expected Outcomes

- **For Patients:** Shorter physical waiting times, transparent queue visibility, guided department selection, and permanent digital access to cross-hospital medical history.
- **For Doctors:** Immediate access to verified prior diagnoses, medications, and lab reports at the point of care, reducing redundant testing.
- **For Hospital Administrators:** Improved outpatient throughput, real-time visibility into department bottlenecks, and streamlined doctor/staff coordination.
- **For Engineering Evaluation:** A production-style, multi-service B.Tech capstone demonstrating full-stack Java/React engineering, relational database design, and Python AI microservice integration.

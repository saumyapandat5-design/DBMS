# PlaceSmart — Smart College Placement & Recruitment Management System (DBMS Capstone)

A full-stack **DBMS Capstone Project** featuring a normalized relational SQLite database (`node:sqlite`), an Express REST API with atomic transactions, a **disk-backed categorized File Storage Vault** (`resumes`, `jd_docs`, `offer_letters`, `certificates`) with SHA-256 checksums, and a React + Vite multi-role frontend.

## Architecture & DBMS Highlights
- **15 Normalized Tables (3NF/BCNF)**: `departments`, `users`, `stored_files`, `students`, `skills`, `student_skills`, `companies`, `job_drives`, `drive_eligible_departments`, `drive_required_skills`, `applications`, `interview_rounds`, `interview_evaluations`, `offers`, `audit_logs`.
- **SQL Views**: `v_student_placement_summary`, `v_drive_analytics`, `v_department_placement_stats`.
- **SQL Triggers**:
  - `trg_application_audit_insert` & `trg_application_status_audit` (automated audit trail)
  - `trg_offer_accepted_update_student` (automatically marks student `placed` & application `accepted` on offer acceptance)
  - `trg_student_updated_at`
- **File Storage Subsystem**:
  - Multipart upload (`multer`) to `backend/storage/{resumes,jd_docs,offer_letters,certificates,other}`
  - Metadata, MIME type, byte size, and SHA-256 checksum tracked in `stored_files` with Foreign Key links to students, drives, applications, and offers
  - Role-authorized inline preview (`/api/files/:id/view`), download (`/api/files/:id/download`), and delete (`/api/files/:id`)
- **DBMS SQL Inspector**: Live read-only SQL query console (`SELECT`, `WITH`, `EXPLAIN QUERY PLAN`), schema/FK explorer, and Views/Triggers/Indexes viewer built right into the UI.

## Quick Start

### 1. Start Backend (Port 5000)
```bash
cd backend
npm install
npm start
```
The SQLite database (`backend/data/placesmart.db`) and sample PDF resumes, job descriptions, and offer letters (`backend/storage/`) are automatically created and seeded on first startup.

### 2. Start Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` (or build `frontend` with `npm run build` and Express will serve it directly on `http://localhost:5000`).

## Demo Accounts (Password: `password123`)
| Role | Email | Notes |
| --- | --- | --- |
| TPO Admin | `tpo@college.edu` | Full analytics, company verification, audit logs |
| Student (Placed) | `aarav@college.edu` | CSE, CGPA 9.15, accepted offer at CloudScale |
| Student (Unplaced) | `diya@college.edu` | CSE, CGPA 8.75, interviewing & eligible for drives |
| Student (Offer Pending) | `rohan@college.edu` | IT, CGPA 8.20, pending offer from FinPulse |
| Recruiter | `hr@cloudscale.io` | Verified company with active drives & applicants |
| Recruiter | `talent@finpulse.in` | Verified company with active drives & applicants |

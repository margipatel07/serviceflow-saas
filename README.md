# ServiceFlow SaaS

Multi-tenant service booking, appointment management, and quote/invoice dashboard built with **FastAPI**, **PostgreSQL**, **Docker**, and a **React + TypeScript + Vite** frontend.

## Live Deployments

- **Frontend (Vercel):** https://serviceflow-frontend-gray.vercel.app
- **Backend API (Render):** https://serviceflow-backend-26hs.onrender.com
- **API Docs (Swagger):** https://serviceflow-backend-26hs.onrender.com/docs
- **Source Code (GitHub):** https://github.com/margipatel07/serviceflow-saas

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS (`frontend/`) |
| **Backend** | FastAPI, SQLAlchemy, Alembic, Pydantic (`backend/` / root) |
| **Database** | PostgreSQL |
| **Infra & DevOps** | Docker, Docker Compose, GitHub Actions (Playwright E2E), Vercel, Render |

## Architecture Overview

- **Multi-Tenant Isolation:** Workspaces (e.g., *Apex Wellness Studio*, *Metro Auto Care*) are scoped with tenant-aware auth and API headers so data stays separated across organizations.
- **Service Layer:** FastAPI exposes `/health`, auth routes (`/api/v1/auth/*`), tenant routes (`/api/v1/tenants/*`), service catalog reads, appointment mutations, and quote/invoice workflows.
- **Frontend State:** `App.tsx` coordinates auth sessions, workspace switching, overview counters, and optimistic/loading states (`busyAppointmentId`) during mutations.

## What Works vs. Known Limitations

### Working (Verified)
- **Auth & Workspace Switching:** Login flow and switching between tenant workspaces.
- **Overview Metrics:** Live counts for active services, scheduled bookings, and quotes/invoices.
- **Appointments (`Bookings` Tab):** Creating bookings via Quick Book, confirming status (`PATCH /appointments/{id}`), and deleting records (`DELETE /appointments/{id}` -> `204 No Content`) with persistence across refreshes.
- **CORS & Production Routing:** Vercel frontend communicating with the Render FastAPI backend and Swagger docs.

### Current Limitations / Incomplete
- **Service Creation UI:** Services are currently read/seeded rather than created from a dedicated dashboard form.
- **End-to-End Mutation Coverage:** Appointment `PATCH`/`DELETE` and invoice flows need broader automated integration tests against a fresh Postgres instance.
- **Repo Hygiene:** Temporary/backup artifacts (such as `.bak` files) should be excluded via `.gitignore` and kept out of `main`.

## Running Locally

### Option 1: Docker Compose (Recommended)

```bash
docker compose up --build
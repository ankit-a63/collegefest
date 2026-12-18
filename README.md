# FESTORA 2027 — Cultural & Technical Fest Management Platform

Official event-management SaaS platform for **Government Polytechnic Bansdeeh, Ballia, Uttar Pradesh, India** ([gpballia.com](https://gpballia.com/)).

- **Event:** Cultural Fest cum Technical Fest 2027
- **Dates:** 13 & 14 February 2027
- **Star Night:** 14 February 2027 (Featuring **Aastha Singh** & **Kallu**)
- **Tagline:** *Two Days. One Campus. Countless Memories.*

---

## Project Structure

```text
E:\College fest\
├── package.json
├── .env.example
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── database/
│   │   ├── migrations/
│   │   │   └── 001_initial_schema.sql
│   │   ├── migrate.ts
│   │   └── seed.ts
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/ (db.ts, env.ts)
│   │   ├── middleware/ (auth.ts, errorHandler.ts, rateLimit.ts)
│   │   ├── services/ (audit.ts, crypto.ts, pdf.ts, socket.ts)
│   │   └── routes/ (activation.ts, admin.ts, auth.ts, community.ts, entry.ts, events.ts, food.ts, health.ts, public.ts, student.ts)
│   └── tests/
│       └── e2e.test.ts
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    ├── public/posters/
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── context/AuthContext.tsx
        ├── lib/ (api.ts, offlineGate.ts, socket.ts)
        ├── types/index.ts
        ├── components/
        │   ├── 3d/ (FestStageCanvas.tsx, CampusMap3D.tsx)
        │   ├── layout/ (Navbar.tsx, Footer.tsx)
        │   └── ui/ (DataTable.tsx, DigitalPassCard.tsx, ModalDialog.tsx, QRScannerBox.tsx)
        └── pages/ (HomePage.tsx, ActivatePage.tsx, StarNightPage.tsx, EventsPage.tsx, FoodCourtPublicPage.tsx, LoginPage.tsx, StudentPortalPage.tsx, VendorPortalPage.tsx, GatePortalPage.tsx, AdminDashboardPage.tsx)
```

---

## Database & Environment Setup

1. Ensure MySQL 8+ or MariaDB 10.4+ is running locally on `127.0.0.1:3306`.
2. Copy environment files:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
   Set `ENABLE_DEMO_SEED=true` in `backend/.env` for local development seeding of code `1234` (keep `false` in production).
3. Install dependencies:
   ```bash
   npm run install:all
   ```
4. Run migrations & seed:
   ```bash
   npm run migrate
   npm run seed
   ```

---

## Running Locally

Start backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

Run end-to-end tests:

```bash
npm test
```

---

## Seeded Local Development Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| Super Admin | `admin@festora2027.in` | `Admin@Festora2027` |
| Event Coordinator | `coordinator@festora2027.in` | `Staff@Festora2027` |
| Finance Manager | `finance@festora2027.in` | `Staff@Festora2027` |
| Registration Manager | `reg@festora2027.in` | `Staff@Festora2027` |
| Cultural Team | `cultural@festora2027.in` | `Staff@Festora2027` |
| Technical Team | `tech@festora2027.in` | `Staff@Festora2027` |
| Food Vendor (Stall 1) | `vendor1@festora2027.in` | `Vendor@Festora2027` |
| Gate Volunteer | `gate@festora2027.in` | `Gate@Festora2027` |
| Activated Sample Student | `aarav.student@festora2027.in` | `Student@Festora2027` |

- **Local Development Demo Activation Code:** `1234` (seeded only when `NODE_ENV !== 'production'` and `ENABLE_DEMO_SEED=true`).

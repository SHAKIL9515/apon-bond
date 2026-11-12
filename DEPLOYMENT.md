# Apon Bond Healthcare — Deployment & Configuration Guide

This guide documents the deployment configuration, environment variables, and production setup for **Apon Bond**.

---

## 1. Environment Variables Overview

| Variable | Description | Default (Local) | Production Example |
| :--- | :--- | :--- | :--- |
| `PORT` | Port for Express backend | `5000` | `5000` (or assigned by host) |
| `NODE_ENV` | Runtime environment | `development` | `production` |
| `CORS_ORIGIN` | Comma-separated list of allowed frontend domains | `http://localhost:5173,http://localhost:8443` | `https://apon-bond.vercel.app` |
| `JWT_SECRET` | Secret key for JWT signing | `apon-bond-local-dev-secret-key-2026` | *(generate a 32+ char random string)* |
| `DATABASE_URL` | *(Optional, backend)* PostgreSQL connection string | *(empty / In-Memory fallback)* | `postgres://user:pass@host/db` (Render Internal URL) |
| `VITE_API_URL` | *(Optional, frontend)* Target URL for backend API | *(empty / uses Vite proxy)* | `https://apon-bond.onrender.com` |

---

## 2. Frontend Deployment (Vercel)

### Automatic Deployment:
1. Push your repository to **GitHub**.
2. Log into [Vercel](https://vercel.com) and click **"Add New Project"**.
3. Import your GitHub repository.
4. Set the project configuration:
   * **Framework Preset**: `Vite`
   * **Root Directory**: `./`
   * **Build Command**: `npm run client:build`
   * **Output Directory**: `dist`
5. Configure Environment Variables in Vercel:
   * `VITE_API_URL`: `https://apon-bond.onrender.com` (Your live Render backend URL)
6. Deploy! Vercel will automatically apply [`vercel.json`](./vercel.json) for client-side routing.

---

## 3. Backend Deployment (Render)

### Option A: Using `render.yaml` Blueprint
1. In [Render Dashboard](https://dashboard.render.com), go to **Blueprints**.
2. Connect your GitHub repository.
3. Render detects [`render.yaml`](./render.yaml) and provisions the service automatically.

### Option B: Manual Web Service
1. In Render Dashboard, click **New +** -> **Web Service**.
2. Connect your repository.
3. Configure:
   * **Runtime**: `Node`
   * **Build Command**: `npm install --include=dev && npm run server:build`
   * **Start Command**: `npm run server:start`
4. Add Environment Variables:
   * `NODE_ENV`: `production`
   * `PORT`: `5000`
   * `CORS_ORIGIN`: `https://apon-bond.vercel.app`
   * `JWT_SECRET`: *(Click Generate or enter secret)*
5. Click **Create Web Service**.

---

## 4. Local Development

Run both the Vite frontend and the Express backend simultaneously:

```bash
npm run dev
```

* **Frontend**: [http://localhost:5173](http://localhost:5173)
* **Backend API**: [http://localhost:5000/api](http://localhost:5000/api)
* **Vite Proxy**: Any request from the frontend to `/api/*` is forwarded to `http://localhost:5000`.

---

## 5. Architecture & Temporary Storage Disclaimer

* **No Database**: As configured, user registrations, bookings, and inquiries are stored in memory.
* **Ephemeral Notice**: Data is maintained for demonstration purposes and resets when the backend server restarts.
* **Future Database Migration**: The application uses the **Repository Pattern** (`server/repositories/types.ts`). A database (PostgreSQL, MySQL, Supabase, etc.) can be attached in the future simply by creating a database-backed repository implementation without rewriting controllers, routes, or frontend components.

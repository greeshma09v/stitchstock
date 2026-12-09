# StitchStock Public Deployment Guide

This guide covers deploying **StitchStock** publicly using:
- **Database**: Neon PostgreSQL (already migrated to `6cd82f2e10e3`)
- **Backend + `/mcp`**: Render (or Railway)
- **Frontend Dashboard**: Vercel (or Netlify)

---

## Step 1 — Push Code to GitHub

Make sure `backend/.env` is **not** committed (it is already in `.gitignore`).

```powershell
git add .
git commit -m "Complete StitchStock backend, MCP server, and React dashboard"
git push origin master
```

---

## Step 2 — Deploy Backend + MCP Server on Render

1. Sign in to [Render](https://render.com) and click **New → Blueprint** (or **New → Web Service**).
2. Connect your GitHub repository (`stitchstock`).
   - If using **Blueprint**, Render reads `render.yaml` automatically.
   - If configuring manually:
     - **Root Directory**: `backend`
     - **Runtime**: `Python 3` (set `PYTHON_VERSION=3.12.10`)
     - **Build Command**: `pip install -r requirements.txt`
     - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     - **Health Check Path**: `/health`
3. Add Environment Variables on Render:
   - `DATABASE_URL`: *(paste your Neon PostgreSQL URL from `backend/.env`)*
   - `CORS_ORIGINS`: `http://localhost:5173` *(update with your Vercel URL in Step 4)*
   - `MCP_ALLOWED_HOSTS`: `*`
   - `MCP_STATELESS`: `true`
4. Deploy and copy your public backend URL, e.g.:
   `https://stitchstock-api.onrender.com`
5. Verify in browser:
   - `https://stitchstock-api.onrender.com/health` → `{"status":"healthy","application":"StitchStock"}`
   - `https://stitchstock-api.onrender.com/docs` → Swagger UI

---

## Step 3 — Deploy Frontend Dashboard on Vercel

1. Sign in to [Vercel](https://vercel.com) → **Add New → Project** → import your `stitchstock` GitHub repo.
2. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variable:
   - `VITE_API_BASE_URL`: `https://stitchstock-api.onrender.com` *(your exact Render URL, no trailing slash)*
4. Click **Deploy** and copy your public frontend URL, e.g.:
   `https://stitchstock.vercel.app`

*(SPA routing is pre-configured via `frontend/vercel.json` and `frontend/public/_redirects` for Netlify.)*

---

## Step 4 — Update Backend `CORS_ORIGINS`

1. Go back to your Render service → **Environment**.
2. Set `CORS_ORIGINS` to your deployed frontend URL (comma-separated if multiple):
   ```text
   https://stitchstock.vercel.app,http://localhost:5173
   ```
3. Save & let Render redeploy (~30 seconds).
4. Open `https://stitchstock.vercel.app` and confirm the bottom-left sidebar shows **Backend: Connected**.

---

## Step 5 — Connect Claude to Your Public `/mcp` Endpoint

1. Open **Claude.ai** (browser) or **Claude Desktop**.
2. Go to **Settings → Connectors → Add custom connector**.
3. Enter:
   - **Name**: `StitchStock`
   - **Remote MCP server URL**: `https://stitchstock-api.onrender.com/mcp`
4. Start a new chat with Claude, enable the **StitchStock** connector, and test:
   > *"List my categories, units, and suppliers in StitchStock, then add a product and check low-stock items."*
5. Refresh `https://stitchstock.vercel.app` to see Claude's changes appear live.

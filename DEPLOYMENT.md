# Shimu Hostel Deployment Preparation

This repository is prepared for:

- **Frontend:** GitHub Pages (project site at `/shimu-hostel/`)
- **Backend:** Render Node.js Web Service
- **Database:** existing MongoDB Atlas

No deployment, push, Render service creation, or database mutation is performed by this preparation. Review the changes before making the repository live.

---

## 1. Repository review

Before publishing:

1. Confirm all intended work is committed by you (this task does not commit).
2. Confirm no `.env` file is tracked:

   ```bash
   git ls-files | grep -E '(^|/)\.env' || echo "No tracked .env files"
   ```

3. Safe templates exist at `.env.example` and `backend/.env.example`. Copy them to `.env` locally and fill values locally only.
4. Never place secrets in `VITE_*` variables. Vite values are embedded into the public frontend bundle.

---

## 2. Local development

Frontend (repo root):

```bash
npm ci
npm run dev
```

Backend:

```bash
cd backend
npm ci
npm run dev
```

Local frontend uses `http://localhost:5000` when `VITE_API_URL` is not set. To override it locally, use root `.env`:

```env
VITE_API_URL=http://localhost:5000
```

Backend local values live in `backend/.env` (`MONGODB_URI`, `JWT_SECRET`, optional `PORT=5000`, optional `CORS_ORIGIN`).

---

## 3. Backend on Render

Render blueprint: `render.yaml` at the repository root.

Actual backend configuration:

| Setting | Value |
| --- | --- |
| Backend root directory | `backend` |
| Build command | `npm ci` |
| Start command | `npm start` (`node src/server.js`) |
| Health check path | `/api/health` |
| Runtime | Node.js (project uses Node 22 in GitHub Actions) |

The server listens on `process.env.PORT || 5000` and binds explicitly to `0.0.0.0`.

### Required Render environment variables

Set these in the Render dashboard (the blueprint marks secrets as `sync: false`):

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string. Secret. |
| `JWT_SECRET` | JWT signing secret. Secret. Must be strong and stable. |
| `NODE_ENV` | Set to `production`. Required so demo logins and dev preview endpoints stay disabled. |
| `CORS_ORIGIN` | Comma-separated list of exact allowed browser origins. Set to the real GitHub Pages origin after it exists. |

`PORT` is supplied by Render automatically; do not invent a value. Local `PORT=5000` is only the development fallback.

`CORS_ORIGIN` format:

```env
CORS_ORIGIN=https://<your-actual-github-pages-origin>
```

Use the exact origin shown by GitHub Pages: scheme and host only, no path and no trailing slash. Multiple origins may be comma-separated. Wildcards are not used.

### Health check

`GET /api/health` is an existing, non-sensitive endpoint. It returns server status and whether Mongoose is connected. It does not return connection strings, account data, or secrets.

---

## 4. Frontend on GitHub Pages

Workflow: `.github/workflows/deploy.yml`

- Triggers on push to `main` (the current branch convention).
- Runs `npm ci` and `npm run build`.
- Requires the repository variable `VITE_API_URL`.
- Publishes `./dist` with `actions/upload-pages-artifact@v3` and `actions/deploy-pages@v4`.
- Vite base is already `/shimu-hostel/` in `vite.config.js`.

### Configure `VITE_API_URL`

In GitHub: **Settings → Secrets and variables → Actions → Variables → New repository variable**

- Name: `VITE_API_URL`
- Value: the exact public Render backend URL you obtain after deployment

Do **not** put JWT secrets, MongoDB credentials, demo passwords, or database URLs in this variable. It is public at build time.

The workflow fails early with a clear message if `VITE_API_URL` is missing, rather than silently building a frontend that calls localhost.

### GitHub Pages setup

In GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

After the first successful workflow run, GitHub displays the project-site URL. Use that exact origin as the Render `CORS_ORIGIN`.

### Direct route refresh

GitHub Pages is static hosting, so direct requests to `/shimu-hostel/login`, `/shimu-hostel/dashboard/...`, `/shimu-hostel/manager/...`, etc. would normally return 404.

This repository now includes:

- `public/404.html`: encodes the requested route into the query string.
- Inline restore script in `index.html`: restores the route with `history.replaceState` before React Router mounts.

Keep both files when changing deployment configuration.

---

## 5. MongoDB Atlas review (manual)

Do not run seed scripts with `--apply` for deployment preparation.

Before production deployment:

1. Review **Network Access** in Atlas.
2. Allow only the egress IP addresses Render provides for your service, if available.
3. Do **not** enable `0.0.0.0/0` access unless you explicitly accept that the database is reachable from the internet and have separately secured it.
4. Use a dedicated database user with least-privilege access.
5. Confirm TLS/connection settings are intact.

No Atlas network rules or records were changed by this task.

---

## 6. Demo accounts and production safety

Demo Member (`demo_member`) and Demo Manager (`demo_manager`) remain local/preview conveniences using normal backend credential login.

Production protections already present:

- `NODE_ENV=production` blocks demo-account login.
- `NODE_ENV=production` blocks demo sessions in middleware.
- Dev preview routes under `/api/dev` are not mounted in production and also check `NODE_ENV` in handlers.
- Frontend has no demo password and no quick-login buttons.

Set `NODE_ENV=production` on Render. Do not rely on demo accounts for the live site.

---

## 7. Manual deployment after review

1. Review and commit your changes (this task does not commit or push).
2. Confirm no secrets are tracked and fill local `.env` files only locally.
3. Review Atlas network access and database user permissions.
4. Connect the repository to Render and create a Web Service from `render.yaml`.
5. Set Render environment variables: `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, `CORS_ORIGIN`.
6. Deploy the backend and copy its public URL.
7. Add GitHub repository variable `VITE_API_URL` with that exact URL.
8. Confirm GitHub Pages source is **GitHub Actions**.
9. Push to `main` when you are ready; the workflow builds and publishes the frontend.
10. Test from an external browser:
    - `/shimu-hostel/`
    - `/shimu-hostel/login`
    - `/shimu-hostel/dashboard` and subsections
    - `/shimu-hostel/manager` and subsections
    - backend `/api/health`
    - normal credential login with a real account
11. Re-check CORS and API URL if any request fails.

---

## 8. Troubleshooting

| Symptom | Check |
| --- | --- |
| Login fails in production | `VITE_API_URL` was set before the frontend build; browser console shows the expected backend origin. |
| CORS error | Render `CORS_ORIGIN` exactly matches the GitHub Pages origin (scheme + host, no path). |
| Backend appears offline | Render free services may sleep; call `/api/health` to wake/check it. |
| Direct route gives 404 | Confirm `dist/404.html` exists and Pages source is GitHub Actions. |
| Demo login blocked | Expected in production when `NODE_ENV=production`. Use a real account. |
| Sound not heard | Browser autoplay policies may block Web Audio until a user gesture; popup behavior is unaffected. |

---

## 9. Under-development notification sound

The shared popup `src/pages/meals/MealActionPopup.jsx` now plays a short, original Web Audio tone when `This feature is not developed yet.` opens.

- Sound logic lives in `src/utils/underDevelopmentSound.js`.
- It plays once per popup opening, not on unrelated renders or errors.
- Popup text, animation, timing, and dismissal are unchanged.
- Audio failure is silent and cannot break the popup.
- Tune or disable it via `UNDER_DEVELOPMENT_SOUND` in the utility file.

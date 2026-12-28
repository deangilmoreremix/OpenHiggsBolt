# SmartReports / SmartVideo SmartSales AI — Onboarding Guide

## Deployment Information

| Property | Value |
|----------|-------|
| **Deployment Name** | `smartvideo-smartsales-ai` |
| **Deployment ID** | `d90695d8-4838-4923-9b37-fc50b1418764` |
| **Stub ID** | `7c4eb0db-6332-49d2-bf20-fea40ccda393` |
| **Version** | v8 (Active) |
| **App ID** | `e577d82b-b148-4a91-95b6-9d753f2b8a9c` |
| **Workspace** | `6004c5` (`c5880882-d0df-4abf-99df-d2febbc5d8a0`) |
| **Status** | ACTIVE — scaled to 1 replica |

## Access URL

**Production URL:**
```
https://7c4eb0db-6332-49d2-bf20-fea40ccda393-8080.app.beam.cloud
```

The application runs on **FrankenPHP (PHP 8.5.12) + Caddy** internally on port **8080**. Beam Cloud exposes it via HTTPS on the standard domain pattern.

---

## Onboarding Flow (Manual — Browser Required)

> ⚠️ **This cannot be automated via API.** The onboarding wizard is a web-based setup that requires human interaction in a browser.

### Steps

1. **Open the URL** in a browser:
   ```
   https://7c4eb0db-6332-49d2-bf20-fea40ccda393-8080.app.beam.cloud
   ```

2. **Onboarding Wizard** — The app will present a step-by-step setup:
   - **Database Configuration** — Connect to a PostgreSQL database (Render Managed Postgres or external)
   - **Admin User Creation** — Create the first administrator account (email, password, name)
   - **Application Settings** — Configure app name, timezone, locale, etc.
   - **License / API Keys** — Enter any required license keys or third-party API credentials (e.g., MuAPI for video generation)
   - **Email/SMTP Setup** — Configure outgoing email for notifications/password reset

3. **Complete Setup** — Submit the form. The app will:
   - Run Doctrine migrations (`DoctrineMigrations\Version20261214130000` already at latest)
   - Create database schema
   - Initialize admin user
   - Write configuration to persistent storage

4. **Sign In** — Use the admin credentials you created to access the dashboard.

---

## What the Logs Show

The container startup logs confirm:

```
[OK] Already at the latest version ("DoctrineMigrations\Version20261214130000")
[OK] Installed. Open the instance in a browser: the onboarding sets it up step by step.
```

This means:
- ✅ Database migrations are current
- ✅ Codebase is installed and ready
- ⏳ **Onboarding has NOT been completed yet** — this is the first run

---

## Technical Details

### Stack
- **Runtime**: FrankenPHP 1.x (PHP 8.5.12) with 4 worker threads
- **Web Server**: Caddy 2 (auto-HTTPS via Beam Cloud)
- **Framework**: Symfony-based (Doctrine ORM, migrations)
- **Database**: Requires PostgreSQL (configured during onboarding)

### Environment Variables (Managed by Beam)
- `DATABASE_URL` — Set during onboarding, stored in Beam secrets
- `APP_SECRET` — Auto-generated on first run
- `FRANKENPHP_CONFIG` — `/etc/frankenphp/Caddyfile`
- `PHP_INI_SCAN_DIR` — Standard PHP config

### Persistent Data
- Database: External (Render Postgres or user-provided)
- File storage: `/data` (Caddy certs, autosave config)
- Uploads: Configured during onboarding

---

## Troubleshooting

| Issue | Resolution |
|-------|------------|
| **502 / 503 on first load** | Wait 30–60s for container to fully start (FrankenPHP warmup) |
| **Database connection failed** | Verify `DATABASE_URL` format: `postgresql://user:pass@host:5432/dbname?sslmode=require` |
| **Onboarding stalls** | Check browser console for JS errors; ensure all required fields filled |
| **TLS/SSL warnings** | Beam Cloud manages certs automatically; allow self-signed in dev if needed |

---

## Scaling Notes

- **Current**: 1 replica (minimum for onboarding)
- **Production**: Scale to 2+ for HA after onboarding complete
- **Scale to zero**: `beam deployment scale d90695d8-4838-4923-9b37-fc50b1418764 --replicas 0`
- **Scale up**: `beam deployment scale d90695d8-4838-49d2-bf20-fea40ccda393 --replicas N`

---

## Related Commands

```bash
# View live logs
beam logs --deployment-id d90695d8-4838-49d2-bf20-fea40ccda393 --follow

# Check deployment status
beam status --format json

# Scale deployment
beam deployment scale d90695d8-4838-49d2-bf20-fea40ccda393 --replicas 2

# Stop deployment
beam deployment stop d90695d8-4838-49d2-bf20-fea40ccda393
```

---

## Next Steps After Onboarding

1. ✅ Complete browser-based onboarding wizard
2. ✅ Verify admin login works
3. ✅ Configure any integrations (SMTP, API keys, webhooks)
4. ✅ Scale to 2+ replicas for production HA
5. ✅ Set up monitoring/alerts (Render metrics, logs)
6. ✅ Document admin credentials securely (password manager)

---

*Generated: 2026-12-22 | Deployment: smartvideo-smartsales-ai v8 | Beam Workspace: 6004c5*
# Daily Task Tracker

A lightweight everyday task app to:
- add tasks for today,
- set estimated time in minutes,
- set a "complete before" time,
- get alerts for overdue (undone) tasks.

## Run locally

```bash
python3 -m http.server 4173
```

Open: `http://localhost:4173`

## Deployment

This repository is configured to deploy automatically to **GitHub Pages** using:
- `.github/workflows/deploy-pages.yml`

### What to do once in GitHub repo settings
1. Go to **Settings → Pages**.
2. Set **Build and deployment** source to **GitHub Actions**.
3. Push to `main` (or `work`, which is also enabled in workflow).

After the workflow succeeds, your site URL will appear in the workflow run summary.

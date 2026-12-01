# Development

How to run BlunderProof in development mode, check changes, and deploy. The project overview is in [README.md](README.md); the full layout and conventions are in [CLAUDE.md](CLAUDE.md).

Everything runs in Docker; you only need Docker, `make` and git on your machine.

## Stack

| | |
|---|---|
| Client | Vue 3 + Quasar (Vite, TypeScript, `<script setup>`), in `client/` |
| Server | Django 5.2 + Django REST Framework, python-chess for the rules, in `server/` |
| Database | PostgreSQL |
| Auth | Google sign-in (session cookies; JWT endpoints too). Username/password only in dev. |
| Run | Docker Compose: dev is `docker-compose.yml` + `docker-compose.override.yml` (builds locally, loaded automatically); prod is `docker-compose.prod.yml` on its own (prebuilt images from GHCR, via `COMPOSE_FILE` in the box's `.env`) |

## Setup

```bash
cp .env.example .env        # then set SECRET_KEY (the file says how to generate one)
make dev                    # build, start in the background, follow logs
make migrate
make seed                   # dev superuser ($USER / password "a") + a demo game
```

- Client (Quasar dev server): http://127.0.0.1:8007
- API (Django): http://127.0.0.1:8008

`make help` lists every shortcut. They wrap the scripts in `docker-scripts/` (each takes `-h`).

| Command | Does |
|---|---|
| `make dev` | Build, start on the new images, follow logs |
| `make up` / `make stop` | Start in the background / stop |
| `make update` | Dev: pull base images, rebuild, restart, migrate (keeps data) |
| `make logs` | Follow logs |
| `make migrate` / `make makemigrations` | Apply / create migrations |
| `make console` / `make shell` | Bash / Django shell in the server container |
| `make restart-client` | When Vite gets stuck on new files |

After changing `requirements*.in`, `package.json` or a Dockerfile, run `make update` (or `make dev`). A build alone doesn't change the running containers.

## Workflow

Work happens on `develop`; `master` is what's deployed. Run the checks below, push `develop` (CI runs), then merge `develop` into `master` and deploy.

Two rules always apply: nothing may help during a live game ([FAIR_PLAY.md](FAIR_PLAY.md)), and chess facts in tests and samples are checked with python-chess.

## Checks

```bash
make ci                     # Django check, migrations check, flake8, pip check, pytest, client lint
make test ARGS="-k stalemate"
make e2e                    # Playwright on a production build
```

These run inside the running containers. GitHub Actions runs the same on every push to `develop` and `master` (`.github/workflows/`: client, server, scripts).

## Deploying

The prod box builds nothing. On every push to `master`, GitHub Actions (`.github/workflows/images.yml`) builds the server, db and nginx images (the nginx one contains the built client) and pushes them to GHCR, tagged with the commit. The box runs the standalone prod compose file (`COMPOSE_FILE=docker-compose.prod.yml` in its `.env`) and pulls those images. That file copies some settings from `docker-compose.yml`; `scripts/check-compose-sync` checks they match (CI runs it too).

```bash
make deploy                 # on the box: git pull + wait for that commit's images + pull + restart + migrate
make prod-check             # containers up, site and API answering
```

| | |
|---|---|
| New box, start to finish | `scripts/prod/first-start` ([plans/prod-update-plan.md](plans/prod-update-plan.md)) |
| HTTPS (Let's Encrypt) | `make https` (certificate + renewal cron) |
| Roll back | `scripts/prod/deploy --tag <first 12 characters of a commit>` |
| Cleanup after a move | `scripts/prod/post_deploy_cleanup` |
| SSH from WSL | `scripts/ssh-prod` |
| What the box looks like | [plans/prod-report.md](plans/prod-report.md) |
| Where deploys are headed | [plans/deploy-plan.md](plans/deploy-plan.md) |

## Configuration

Each environment variable is set in exactly one place: `DATABASE_URL` and `POSTGRES_*` in `docker-compose.yml`, everything else in `.env` (see [.env.example](.env.example)). `DEBUG` is on only when `.env` says so (`true` or `1`).

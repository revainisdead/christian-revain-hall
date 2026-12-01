# Development

For working on BlunderProof. The project overview is in [README.md](README.md); the full layout and conventions are in [CLAUDE.md](CLAUDE.md).

## Stack

| | |
|---|---|
| Client | Vue 3 + Quasar (Vite, TypeScript, `<script setup>`), in `client/` |
| Server | Django 5.2 + Django REST Framework, python-chess for the rules, in `server/` |
| Database | PostgreSQL |
| Auth | Google sign-in (session cookies; JWT endpoints too). Username/password only in dev. |
| Run | Docker Compose: `docker-compose.yml` (base) + `docker-compose.override.yml` (dev, loaded automatically) or `docker-compose.prod.yml` (prod, via `COMPOSE_FILE` in `.env`) |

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
| `make update` | Pull base images, rebuild, restart, migrate (keeps data) |
| `make logs` | Follow logs |
| `make migrate` / `make makemigrations` | Apply / create migrations |
| `make console` / `make shell` | Bash / Django shell in the server container |
| `make restart-client` | When Vite gets stuck on new files |

After changing `requirements*.in`, `package.json` or a Dockerfile, run `make update` (or `make dev`). A build alone doesn't change the running containers.

## Checks

```bash
make ci                     # Django check, migrations check, flake8, pip check, pytest, client lint
make test ARGS="-k stalemate"
make e2e                    # Playwright on a production build
```

These run inside the running containers. GitHub Actions runs the same on every push to `develop` and `master` (`.github/workflows/`: client, server, scripts).

## Branches

Work happens on `develop`; `master` is what's deployed. Merge `develop` into `master` when CI is green.

## Deploying

The prod box runs the same compose files, with `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml` in its `.env`.

```bash
make deploy                 # on the box: git pull + rebuild + restart + migrate
make prod-check             # containers up, site and API answering
```

| | |
|---|---|
| New box, start to finish | `scripts/prod/first-start` ([plans/prod-update-plan.md](plans/prod-update-plan.md)) |
| HTTPS (Let's Encrypt) | `make https` (certificate + renewal cron) |
| Cleanup after a move | `scripts/prod/post_deploy_cleanup` |
| SSH from WSL | `scripts/ssh-prod` |
| What the box looks like | [plans/prod-report.md](plans/prod-report.md) |
| Where deploys are headed | [plans/deploy-plan.md](plans/deploy-plan.md) |

## Configuration

Each environment variable is set in exactly one place: `DATABASE_URL` and `POSTGRES_*` in `docker-compose.yml`, everything else in `.env` (see [.env.example](.env.example)). `DEBUG` is on only when `.env` says so (`true` or `1`).

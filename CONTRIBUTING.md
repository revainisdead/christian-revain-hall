# Contributing

How to work on BlunderProof: set up, make a change, get it reviewed and deployed. The project overview is in [README.md](README.md); the full layout and conventions are in [CLAUDE.md](CLAUDE.md).

The code is proprietary (see [LICENSE](LICENSE)), so contributions are by arrangement: ask before starting on something.

## How to contribute

1. **Branch from `develop`** (`git checkout develop && git pull && git checkout -b my-change`). `master` is what's deployed; nobody commits to it directly.
2. **Set up** (below) and make your change. Keep it focused on one thing.
3. **Add or update tests** for what you changed: pytest for the server (`server/<app>/tests/`), Playwright for the client (`client/tests/`).
4. **Run the checks** locally: `make ci` and `make e2e`. Both must pass.
5. **Open a pull request into `develop`.** Say what changed and why, and how you checked it. CI (client, server, scripts) must be green.
6. **After review it's merged into `develop`**, and later `develop` into `master`, which is then deployed (`make deploy`).

### Rules that always apply

- **Fair play (hard rule).** Nothing may help someone during a live game. No feature that takes in an outside, in-progress position (FEN/PGN paste, screen or board capture, browser extensions, overlays, public engine APIs) and returns moves, evaluations, hints or threat arrows. Analysis only applies to positions BlunderProof creates itself, or to finished games. If a change could work as live outside help, raise it before building it. See [FAIR_PLAY.md](FAIR_PLAY.md).
- **Chess facts are checked with python-chess**, never worked out by hand (mate, stalemate, legality, sample positions).
- **Migrations stay clean**: `makemigrations --check` must pass (CI enforces it).
- **Style:** flake8 (`setup.cfg`, max line 99) for Python; ESLint + Prettier for the client; Vue components use `<script setup lang="ts">`.
- **Client state:** one Pinia store group per part of the app (`client/src/stores/`, read its `CONTEXT.md` first).
- **Secrets** go in `.env` (never committed). Each variable lives in one place (Configuration, below).

### Pull request checklist

- [ ] Branched from `develop`, PR targets `develop`
- [ ] `make ci` and `make e2e` pass
- [ ] Tests added or updated
- [ ] No fair-play concerns (or raised in the PR)
- [ ] Docs updated if behavior or commands changed (`CLAUDE.md`, this file, `plans/`)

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

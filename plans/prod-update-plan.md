# Prod Update Plan

Status: draft (2026-12-01). Move the prod box from the old React release to the current BlunderProof (Quasar client, `BpUser`, `chess_local`). This is a one-time migration. After it, every deploy is `make deploy`.

Connect with `scripts/ssh-prod` (key at `~/.ssh/blunderproof_prod`, host is the Elastic IP `3.132.194.70`).

## Why this isn't just `make deploy` the first time

`make deploy` is `git pull --ff-only` + `make update` (rebuild with `--pull`, refresh the client `node_modules` volume, `start -d`, migrate). That's the right command for later deploys. The first time, a few things need handling:

1. **The database volume name is shared with the old release.** The compose files have always named it `christian-hall_db-volume`, so the new stack will mount the **old database**:
   - **Migration history won't match.** The old database has `auth.User`, `bank_*` and `blog_*` tables and old migration rows. The new code uses a custom user model (`accounts.BpUser`), and the `chess_local` migrations were rewritten. `migrate` will fail (`InconsistentMigrationHistory`) or half-apply.
   - **Postgres versions may differ.** If the old volume was created by a different Postgres major version than `postgres:15.2`, the db container won't start at all.
   - **Decision:** the old data is test-only (backend plan, step 2). Dump it as a backup, then start on a fresh database volume.
2. **`master` is behind.** `develop` is 38 commits ahead (Quasar, auth, fair-play, nginx/HTTPS, compose fixes). Merge `develop` → `master` first, and run `make ci` and `make e2e` locally before pushing.
3. **The box may still have Compose v1** (`docker-compose` 1.29 from the old `setup_docker`). The compose files use v2-only features (`service_completed_successfully`, `profiles`). The box needs the `docker compose` plugin.
4. **The Quasar build runs on the box.** The prod `client` service does a one-shot `npm run build` into `client/dist/spa`, and nginx serves that folder. On a 2 GB `t2.small` that can run out of memory without swap.
5. **Old React leftovers:**
   - The `christian-hall_client-node-modules` volume holds React's packages. `make update` / `refresh_client_modules` drops it, but the first `make dev` does too.
   - Old containers from a different checkout or compose project can still be holding ports 80 and 443.
6. **New `.env` keys** (see `.env.example`): `COMPOSE_FILE`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `GOOGLE_CLIENT_ID`, `PASSWORD_LOGIN_ENABLED=false`, `LETSENCRYPT_EMAIL`. Leave `ENABLE_SAMPLE_GAME_LOAD` unset; it defaults to off in builds.
7. **Login needs HTTPS.** Outside DEBUG, cookies are `Secure` and Google sign-in requires an https origin. The site will load after step 5 but login won't work until step 6.

## Steps

### 0. Repo (local, before touching the box)
- [ ] Remove the `TEST DJ CONFIG` print in `server/blunderproof/settings.py:108`. It writes the database password to the prod logs.
- [ ] `make ci` and `make e2e` are green on `develop`.
- [ ] Merge `develop` → `master` and push.

### 1. Safety net
- [ ] EBS snapshot of the instance's volume (EC2 → Volumes → Create snapshot). This is the undo button for everything below.
- [ ] Security group: SSH 22 only from your IP (plus the Instance Connect range `3.16.146.0/29` if you want browser access), 80 and 443 open, nothing else.

### 2. Inventory (read-only)
- [ ] OS, RAM, disk, swap: `cat /etc/os-release; free -h; df -h /`
- [ ] Docker: `docker --version; docker compose version; docker-compose --version`
- [ ] What's running and where: `docker ps -a`, `docker volume ls`, and find the old checkout (`ls ~`; `git -C <dir> log -1`; `git -C <dir> remote -v`).
- [ ] Old Postgres version: `docker run --rm -v christian-hall_db-volume:/v alpine find /v -name PG_VERSION -maxdepth 3 -exec cat {} \;`
- [ ] Any `.env` on the box worth keeping (`SECRET_KEY`, database credentials).

### 3. Back up and retire the old release
- [ ] Dump the old database while it's still running: `docker exec <old db container> pg_dumpall -U <user> > ~/old-prod-$(date +%F).sql`, then `scp` it off the box.
- [ ] Stop the old stack: `docker compose down` (or `docker-compose down`) in the old checkout. Don't use `-v`.
- [ ] Rename the old database volume so the new stack starts fresh and the old data still exists. Docker can't rename volumes, so create `christian-hall_db-volume-react` and copy the files into it with a throwaway container, then `docker volume rm christian-hall_db-volume`.
- [ ] Remove the old client `node_modules` volume: `docker volume rm christian-hall_client-node-modules`.

### 4. Prepare the box
- [ ] Compose v2: `./docker-scripts/setup_docker` (installs `docker-compose-plugin`), or `sudo apt install docker-compose-plugin` if Docker's apt repo is already set up.
- [ ] 2 GB swap (`/swapfile`, added to `/etc/fstab`), if `free -h` shows none.
- [ ] Get the current code: `git pull` on `master` in the existing checkout if it's this repo, otherwise a fresh clone. Clone over HTTPS, or add a deploy key; the box has no GitHub SSH key.
- [ ] Write `.env` from `.env.example`:
  - `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml`
  - a new `SECRET_KEY`
  - the prod hosts and origins
  - `PASSWORD_LOGIN_ENABLED=false`
  - `GOOGLE_CLIENT_ID`
  - `LETSENCRYPT_EMAIL`

### 5. First start
- [ ] `make dev`: build, start (db, server, one-shot client build, nginx), follow logs. Ctrl-C leaves it running. This is `rebuild-env` plus logs. Neither `make dev` nor `rebuild-env` runs migrations, and `--skip-db` only skips `restore_db`.
- [ ] `make migrate` on the fresh database.
- [ ] `make superuser` for yourself (admin).
- [ ] Check:
  - `docker compose ps`: the client exited 0, and server, db and nginx are up.
  - `curl -I http://localhost` returns 200 (or 301 once HTTPS is on).
  - `http://christian-revain-hall.com` shows the Quasar welcome page, not React. Hard-refresh to rule out the browser cache.

### 6. HTTPS (deploy plan, Stage 2)
- [ ] GoDaddy: an A record for `@` pointing to `3.132.194.70`, and a CNAME for `www` pointing to `@`.
- [ ] `make certs-test`, then `make certs-issue`.
- [ ] Add a cron line for `make certs-renew`.
- [ ] Google console: add `https://christian-revain-hall.com` as an authorized JavaScript origin.
- [ ] Sign in with Google, accept fair play, play a move, reload, and check that the move is still there.

### 7. From now on
- [ ] Deploys: merge to `master`, then run `scripts/ssh-prod 'cd <checkout> && make deploy'`.
- [ ] Once the new site has run cleanly for a while, delete `christian-hall_db-volume-react` and the old checkout.

## Rollback

Before step 3, run the old checkout's `docker compose up -d`. After step 3, restore the EBS snapshot from step 1. That puts back the whole disk, including the old volumes.

## Open questions (answered by step 2)

- Is the old release a checkout of this repo, or a different one?
- Which Postgres version created the old volume?
- Is swap already set up?

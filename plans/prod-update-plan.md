# Prod Update Plan

Status: **done 2026-12-01**: `scripts/prod/first-start` ran end to end; https://christian-revain-hall.com is live. Left: step 11 (sign in with Google once the origin is live). Move the prod box from the old React release to the current BlunderProof (Quasar client, `BpUser`, `chess_local`). This is a one-time migration. After it, every deploy is `make deploy`.

**Every step is a script in `scripts/prod/`**, so nothing gets pasted into the instance's terminal. Each script:
- runs from the repo on the box;
- is safe to re-run;
- skips what's already done;
- asks before anything destructive.

You can type the commands in an SSH session, or run them from WSL with `scripts/ssh-prod 'cd ~/christian-revain-hall && scripts/prod/<name>'`.

## Why the first time isn't just `make deploy`

`make deploy` is `git pull --ff-only` + `make update` (rebuild, refresh the client `node_modules` volume, `start -d`, migrate). That's the command for every later deploy. The first time needs more:

1. **The database volume name is shared with the old release.** The compose files have always named it `christian-hall_db-volume`, so the new stack would mount the old database:
   - the old migration history (`auth.User`, `bank`, `blog`) conflicts with `BpUser` and the rewritten `chess_local` migrations;
   - if the old volume was made by a different Postgres major version than 15.2, the db won't start at all.

   The old data is test-only, so it's dumped and set aside, and the new stack starts fresh.
2. **`master` is behind.** `develop` is 34 commits ahead of `origin/master` (last merged 2026-11-03, PR #1), and these scripts only exist on `develop` so far.
3. **The box may still have Compose v1.** The compose files need the v2 plugin.
4. **The Quasar build runs on the box** (one-shot `npm run build` into `client/dist/spa`). On 2 GB of RAM it needs swap.
5. **The prod `.env` is stale** (`DEBUG=true EDITOR=vim UID=1000`). The old release read `.dockerenv`; the new one reads `.env`.
6. **Google login needs HTTPS.** Outside DEBUG, cookies are `Secure` and Google needs an https origin.

## Steps

**One command:** `scripts/prod/first-start` runs steps 5–9 below in order. Each step is safe to re-run and skips what's already done, so after a failure, fix the cause and run it again. The destructive parts (in `retire-old`) still ask first. Each step is also its own script, if you need to run one alone.

| # | Where | Run | What it does |
|---|---|---|---|
| 0 | your machine | (repo work, below) | `master` gets the new code and these scripts |
| 1 | AWS console | (clicks, below) | EBS snapshot (**done**: `blunderproof-backup1`) and security group check |
| 2 | box | `git pull` in `~/christian-revain-hall` | **Done (2026-12-01).** The old containers bind-mount this folder, so the old site runs on the new files until step 7. |
| 3 | box | `scripts/prod/inventory` | **Done (2026-12-01), see `prod-report.md`.** Read-only report. |
| 4 | GoDaddy | (clicks) | **Done (2026-12-01).** A record for `@` → `3.132.194.70`, CNAME for `www` → `christian-revain-hall.com.` |
| 5 | box | `prepare-box` | **Done (2026-12-01).** 2 GB swap (**the low-memory fix** for the Quasar build), the Compose v2 plugin and `make` if missing, warns under 6 GB free |
| 6 | box | `env` | **Done (2026-12-01).** Backs up `.env`, sets the prod keys (table below), generates `SECRET_KEY`, copies `CLIENT_ID` to `GOOGLE_CLIENT_ID`, asks for the Let's Encrypt email |
| 7 | box | `retire-old` | **Done (2026-12-01).** **The site goes down here.** It finds the old db container, then dumps the database to `~/backups/` (stops without a dump or with an empty one unless you confirm) and records where its data lived. Next it copies the volume holding `PGDATA` (on this box the anonymous `16016c24…`) to `christian-hall_db-volume-react`. Then it removes the old containers, `christian-hall_db-volume`, the old static and `node_modules` volumes, the old networks and `client/build/`. Last, it offers to remove the old images. It exits without changes if already done. |
| 8 | box | `start-stack` | **Done (2026-12-01).** Checks 80/443 are free, gives the static volume to uid 1000, runs `make update`: **the one build** (`--pull`), start (waits for the Quasar build), migrate. Then checks the site and offers a superuser |
| 9 | box | `https` (also `make https`) | **Done (2026-12-01).** DNS check, staging rehearsal, real certificate, nginx restart, renewal cron |
| 10 | Google console | (clicks) | **Done (2026-12-01).** Add `https://christian-revain-hall.com` as an authorized JavaScript origin |
| 11 | browser | | Sign in with Google, accept fair play, play a move, reload, and check the move is still there |

From then on: merge to `master`, then run `scripts/ssh-prod 'cd ~/christian-revain-hall && make deploy && make prod-check'`.

### 0. Repo (your machine)
- [x] The `TEST DJ CONFIG` print in `server/blunderproof/settings.py` (it includes the database password) now runs only when `DEBUG` is on, so prod logs never get it.
- [x] `make ci` (45 tests) and `make e2e` (43 passed, 1 skipped) are green on `develop` (2026-12-01).
- [ ] Merge `develop` → `master` and push.
- [ ] If the repo is private, step 2 needs a GitHub token or a deploy key on the box instead of the https clone.

### 1. AWS console
- [x] Take an EBS snapshot (EC2 → Volumes → Create snapshot). **Done 2026-12-01:** `blunderproof-backup1`. The older `backup-crh-increase-volume` (8 GB) dates from when the volume was resized to 30 GB; delete it once the new one shows Completed.
- [ ] Check the security group inbound rules:
  - 22 from your IP (plus `3.16.146.0/29` for browser Instance Connect);
  - 80 and 443 from anywhere;
  - nothing else.

### What `scripts/prod/env` sets

Each key is replaced if it exists, or appended if not. Unrelated keys (`EDITOR`, ...) are kept.

| Key | Value |
|---|---|
| `COMPOSE_FILE` | `docker-compose.prod.yml` (standalone; older boxes' stacked value is updated automatically) |
| `PROD` | `1` |
| `DEBUG` | `false` (only here; the compose files no longer set it) |
| `SECRET_KEY` | generated (kept if already set) |
| `ALLOWED_HOSTS` | `christian-revain-hall.com,www.christian-revain-hall.com` |
| `CSRF_TRUSTED_ORIGINS` | the same two hosts, with `https://` |
| `PASSWORD_LOGIN_ENABLED` | `false` |
| `ENABLE_SAMPLE_GAME_LOAD` | `false` |
| `GOOGLE_CLIENT_ID` | asked, or from the environment |
| `LETSENCRYPT_EMAIL` | asked, or from the environment |
| `UID` | kept, else `id -u` |

If `.dockerenv` exists, the script lists the key names it has that `.env` doesn't, so you can decide whether any are still needed.

## Rollback

- **Before step 4:** nothing has changed; the old site is still running.
- **After step 4:** restore the EBS snapshot from step 1, which puts back the whole disk. For a lighter rollback, the old checkout is still in place and its data is in `christian-hall_db-volume-react`.

## Cleanup (once the new site has run cleanly for a while)
- [ ] Delete the `christian-hall_db-volume-react` volume, the old checkout and `~/backups/old-prod-*`. Copy the dump off the box first if you want to keep it.

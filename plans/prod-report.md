# Prod Report

The prod box as found on 2026-12-01 (`scripts/prod/inventory`), before the move to the current app. Steps are in `prod-update-plan.md`. This file records what was there and what it means for those steps.

## Box

| | Found | Notes |
|---|---|---|
| OS | Ubuntu 20.04.2 LTS (focal) | **Out of standard support since April 2025** (no free security updates). Upgrade later; not part of this move. |
| RAM | 1.9 GiB, about 1.1 GiB available | The old stack is still running |
| Swap | **none** | The Quasar build can run out of memory. `prepare-box` adds 2 GB. |
| Disk | 30 GB, 18 GB used, 12 GB free (60%) | Enough for the new images. Prune old images afterwards. |
| Docker | 24.0.4 | |
| Compose | v2.19.1 plugin, **and** v1.29.2 (`docker-compose`) | The scripts use v2. 2.19 doesn't support `ps --format` table templates (`check` was fixed for that). |
| Docker group | `ubuntu` is a member | |

## Running stack (the old release)

Created by Compose **v1** (underscore names) from `/home/ubuntu/christian-revain-hall`, the same folder as the new checkout.

| Container | State | Published ports | Notes |
|---|---|---|---|
| `christian-revain-hall_nginx_1` | Up 2 months | `0.0.0.0:80` | Port 80 only, no 443 |
| `christian-revain-hall_server_1` | Up 2 months | **`0.0.0.0:8004`** | Django on every interface, bypassing nginx. Only safe while the security group blocks 8004. |
| `christian-revain-hall_db_1` | Up 2 months | **`0.0.0.0:32770`** | **Postgres on every interface.** Only safe while the security group blocks it. |
| `christian-revain-hall_client_1` | Exited (0) 2 months ago | | The old one-shot React build |
| `crazy_fermat` | Exited | | `hello-world` test container, unrelated. Safe to remove. |

The new stack publishes only nginx (80/443). Django and Postgres stay on the internal network.

**Same folder, same project name.** The old containers bind-mount the checkout, and `git pull` has already put the new code under them. The old site is running on mixed files until `retire-old`, so run the steps back to back.

## Volumes

| Volume | Used by new stack | Plan |
|---|---|---|
| `christian-hall_db-volume` | yes (Postgres data) | `retire-old` copies it to `christian-hall_db-volume-react`, then removes it so the new database starts empty |
| `christian-hall_static-volume` | yes (Django `collectstatic`) | Reused. Old files stay in it alongside the new ones (harmless). Clean up later if wanted. |
| `christian-hall_build-volume` | no | Old React build. Delete after the move. |
| `christian-hall_python-packages` | no | Old pip volume. Delete after the move. |
| `16016c24…` (anonymous) | no | **The old Postgres data** (see below). Copied to `christian-hall_db-volume-react` by `retire-old`. Keep until the move is checked. |

There is no `christian-hall_client-node-modules` volume yet. The new stack creates it.

## Old database (found by the second inventory run)

| | |
|---|---|
| Container | `christian-revain-hall_db_1`, Postgres **15.3** |
| `PGDATA` | `/var/lib/postgresql/data/pgdata` |
| Where the data really is | **the anonymous volume `16016c24…`**, mounted at `/var/lib/postgresql/data` |
| `christian-hall_db-volume` | mounted at `/var/lib/postgresql/docker/pgdata`, a path Postgres never uses, so it holds no data |
| Networks | `crh-net` already exists on `172.32.0.0/16` (old stack). `retire-old` removes it and the new stack recreates it. |

What `retire-old` does with this:
- `pg_dumpall` from the running container, to `~/backups/`. This is the backup that matters.
- Copies the volume that holds `PGDATA`, the anonymous one, to `christian-hall_db-volume-react`.
- Removes `christian-hall_db-volume`, so the new stack starts empty.
- Leaves the anonymous volume itself in place. Delete it after the move is checked.

The old data is test-only. The new stack (postgres:15.2) starts with a fresh database.

## Ports

Only 80 is listening (old nginx). 443 is free until `make https`.

## Checkouts and config

| Path | Branch / last commit | Notes |
|---|---|---|
| `~/christian-revain-hall` | `master` @ `92f939e` (2026-12-01, merge of `develop`) | Live checkout. Untracked `client/build/` (old React output); `retire-old` offers to delete it. |
| `~/saltstates` | `master` @ `d00ce89` (2021-09-13) | Salt states from the old setup (deploy plan, Stage 2.5) |

`.env` keys (names only): `PROD DEBUG CLIENT_SECRET CLIENT_ID`.
- No `SECRET_KEY` or `COMPOSE_FILE` yet. `scripts/prod/env` adds them and the other prod keys.
- `CLIENT_ID` is the old name. Settings read `GOOGLE_CLIENT_ID`, so `env` copies `CLIENT_ID` over when `GOOGLE_CLIENT_ID` is missing.
- `CLIENT_SECRET` isn't used: Google sign-in only verifies ID tokens, which needs no secret. **Removed from `.env` (2026-12-01).**

There's no `.dockerenv` in the checkout.

## The move (2026-12-01)

`scripts/prod/first-start` ran end to end. The site is on https and the API answers.

| | Result |
|---|---|
| Old database dump | `~/backups/old-prod-2026-12-01-1909.sql.gz`: **0 tables** (the old database was empty). Mounts recorded in `~/backups/old-prod-db-mounts-2026-12-01-1909.txt`. |
| Old data files | Copied from the anonymous `16016c24…` to `christian-hall_db-volume-react` (1297 files) |
| Old stack | Containers, `christian-hall_db-volume` (unused path), the static volume, the `crh-net` network, `client/build/` and the four old images were removed |
| Build | About 19 minutes, most of it exporting the client image (still with Playwright Chromium: the dev-only change wasn't on `master` yet). The second build in that run was all cache hits. |
| Quasar build on start | About 8 minutes with swap (client exited 0) |
| Migrations | All applied on the fresh database. Superuser created. |
| Certificate | Let's Encrypt for `christian-revain-hall.com` and `www`, **expires 2027-03-01**. Renewal cron: daily 03:17 (`make certs-renew`, log `~/certs-renew.log`). |
| Checks | `http://` → 301, `https://` → 200, `/api/auth/config/` → 200 |
| Disk after | 24 GB used, **5.8 GB free (81%)** |

Seen in the output, all harmless:
- `volume "christian-hall_static-volume" already exists but was not created by Docker Compose`: `start-stack` created it without compose's labels. Fixed in the script for next time; `post_deploy_cleanup` recreates it with the labels on this box.
- The certbot run created a `christian-revain-hall_default` network (certbot isn't on `crh-net`). It's only used for those one-off runs.

Next:
- [x] Google console: `https://christian-revain-hall.com` added as an authorized JavaScript origin (2026-12-01), next to `http://localhost:8007` for dev. Then sign in and play a move (plan, step 11). Once Google sign-in works, turn guest mode off: `GUEST_MODE_ENABLED=false` in `.env`, then `make up`.
- [ ] Next `make deploy` (after merging `develop`) rebuilds the client image **without** Chromium. Then `post_deploy_cleanup` (or `docker image prune -f`) frees the old one. Disk is at 81% until then.

## Security group (checked 2026-12-01)

`sg-088aaeb37706e03d5` (`launch-wizard-1`), inbound rules:

| Port range | Source | Description | Verdict |
|---|---|---|---|
| All (type: All ICMP - IPv4) | home IP (`/32`) | Allow Ping | Fine. ICMP has no ports; "All" in the port column means all ICMP types, not all ports. Could be narrowed to Echo Request (ping only), not worth it for a single IP. |
| 80 | `0.0.0.0/0` | – | Keep: certbot's domain check and the redirect to https. Add a description (`HTTP`). |
| 443 | `0.0.0.0/0` | HTTPS Rule | Keep: the site. |
| 22 | home IP (`/32`) | Allow SSH | Keep. If your home IP changes, update it (EC2 → Security group → Edit → My IP). |
| 22 | `3.16.146.0/29` | EC2 Connect | Keep: browser access, and the fallback when your home IP changes. |
| 4505–4506 | home IP (`/32`) | Allow Salt minions to connect | **Remove** unless this box is a Salt master again. Only your IP can reach it, so it's low risk. |
| 8000 | `0.0.0.0/0` | Open 8000 | **Remove.** Nothing uses 8000: the old server is on 8004, and the new stack publishes only 80/443. |

No IPv6 rules (the instance has no IPv6 address). Ports 8004 and 32770 (the old Django and Postgres) aren't open to anyone.

## Follow-ups (after the move)

`scripts/prod/post_deploy_cleanup`, once the new site has run fine for a few days. It refuses unless `scripts/prod/check` passes, asks before each step, and does:
- [ ] Docker log rotation (`/etc/docker/daemon.json`: 10 MB × 3 per container), then recreates db, server and nginx on it
- [ ] Removes leftover stopped containers (`crazy_fermat`)
- [ ] Removes old volumes: `christian-hall_build-volume`, `christian-hall_python-packages`, `christian-hall_db-volume-react`, and the dangling anonymous `16016c24…`
- [ ] Prunes dangling images, and optionally the build cache
- [ ] Shrinks the journal to 200 MB and clears the apt cache
- [ ] Then: a fresh EBS snapshot, and delete `blunderproof-backup1` and `backup-crh-increase-volume`

By hand:
- [ ] Security group (table above): remove 8000 and 4505–4506
- [ ] Remove the old `docker-compose` v1 so nothing uses it by accident
- [x] Removed `CLIENT_SECRET` from `.env` (2026-12-01)
- [ ] Plan the Ubuntu upgrade (20.04 → 22.04/24.04), or a replacement box (deploy plan, Stage 6)

The prod compose file now has `restart: unless-stopped` on db, server and nginx (added 2026-12-01), so the site comes back by itself after a reboot.

# Deploy Plan

Status: draft. Run BlunderProof on the **existing EC2 instance** and domain, using the same `docker-scripts` and `make` targets as dev, then automate one step at a time toward Terraform.

## Current setup

| | |
|---|---|
| Domain | `christian-revain-hall.com` (http only today); registrar and DNS at **GoDaddy** |
| Instance | EC2 `t2.small` (1 vCPU, 2 GB RAM), us-east-2 |
| Elastic IP | `3.132.194.70` (stays the same through every stage) |
| Private IP | `172.31.1.91` (default VPC) |
| Deploy today | SSH in, then `docker-scripts/setup` + `start` (by hand) |

Each stage below works on its own. Stop at any stage for as long as you like.

---

## Stage 0: Inventory and safety net

Before changing anything on the box:

1. **Snapshot the EBS volume** (EC2 → Volumes → Create snapshot). This is the undo button for everything below. **Done 2026-12-01:** `blunderproof-backup1` (30 GB volume).
1. **Salt setup: backed up (2026-12-01).** The `/etc/salt` configs, states, pillar files and the rest are in the `saltstates` repo. Three things to confirm once:
   - **Is the box's copy committed?** `~/saltstates` on the box was last committed 2021-09-13. `git -C ~/saltstates status` should be clean (inventory now shows a dirty count per checkout).
   - **Pillar secrets:** the repo has real pillar data, so it must stay **private**.
   - **Not needed:** `/etc/salt/pki` (master/minion keys) is regenerated on a new box (re-accept the minion keys). The minion cache under `/var/cache/salt` rebuilds itself.

   Salt manages *what's on a box* (packages, files, services); Terraform manages *which boxes and AWS resources exist*. They complement each other, so the states can come back later (Stage 2.5).
2. Write down what's there:
   ```bash
   cat /etc/os-release              # OS + version
   free -h; df -h /                 # RAM, disk
   docker --version; docker compose version; docker-compose --version
   docker ps -a; docker volume ls   # old containers/volumes
   systemctl list-units --type=service --state=running | grep -iE "nginx|apache|postgres"
   ```
3. Check the **security group**:
   - Inbound should be only **22** (from your IP, not `0.0.0.0/0`), **80** and **443**.
   - Remove anything else (5432, 8000, 8001, ...).

## Stage 1: BlunderProof on the box with the existing scripts

The aim is to deploy with the same commands as dev, plus `PROD=1` (or `COMPOSE_FILE` in `.env`).

### Repo changes first (on `develop`, merged to `master`)

- [x] **Compose v2 plugin.** `docker-scripts/setup_docker` installs `docker-compose` **1.29** (v1). The compose files now use v2 features such as `condition: service_completed_successfully`. Install `docker-compose-plugin` from Docker's apt repo instead, and drop the `newgrp docker` line (it opens a subshell and stalls the script).
- [x] **Stop publishing internal ports in prod:**
  - **Postgres:** the base file publishes `"0:5432"`, a random host port on every interface. Move it to `docker-compose.override.yml` (dev only).
  - **gunicorn:** the prod override publishes `8001:8001`, which bypasses nginx. Use only `expose: [8001]`, so nginx (on the internal network) is the only way in.
- [x] **Low memory.** 2 GB swap added on the box (2026-12-01); since Stage 4 nothing builds there at all.
- [x] **`make deploy`:** one command for the box: `git pull` + `make update` (rebuild, restart on the new images, migrate).

### On the box (first time)

```bash
# swap: guards npm/pip builds against running out of memory on 2 GB
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# stop the old site (keep its volumes until you're sure)
cd <old checkout> && docker-compose down          # or: docker stop $(docker ps -q)

git clone https://github.com/revainisdead/christian-revain-hall.git blunderproof && cd blunderproof
git checkout master
./docker-scripts/setup_docker                      # once, after the Compose v2 fix above
```

`.env` on the box (never committed):

```bash
COMPOSE_FILE=docker-compose.prod.yml   # plain commands = prod (standalone file), no PROD=1 needed
SECRET_KEY=<new random key, not the dev one>
ALLOWED_HOSTS=christian-revain-hall.com,www.christian-revain-hall.com
CSRF_TRUSTED_ORIGINS=https://christian-revain-hall.com,https://www.christian-revain-hall.com
GOOGLE_CLIENT_ID=<prod client id>
PASSWORD_LOGIN_ENABLED=false
```

Generate the key with:
```bash
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
```

Then:
```bash
make dev        # builds, starts (nginx :80, gunicorn, db, one-shot client build); Ctrl-C leaves it running
make migrate
```

**Login won't work yet.** Outside DEBUG, session and CSRF cookies are `Secure` (sent only over https), and Google sign-in requires an https origin. Stage 2 fixes both. Until then, the site loads and shows the login page.

## Stage 2: HTTPS and hardening

### HTTPS with Let's Encrypt (built; see `nginx/`, `docker-compose.prod.yml`, Makefile `certs-*`)

How it fits together:
- **First start:** nginx starts with a temporary self-signed certificate (`nginx/40-ssl-cert.sh`), so it can boot before the real one exists.
- **`:80`** serves `/.well-known/acme-challenge/` from the `certbot-www` volume and 301s everything else to `https://christian-revain-hall.com`. `https://www` also 301s to the bare domain.
- **The `certbot` service** (profile `tools`, never started by `up`) writes certificates to the `letsencrypt` volume. On restart, nginx links to them.
- **Django** trusts nginx's `X-Forwarded-Proto` (`SECURE_PROXY_SSL_HEADER`).

On the box, with the GoDaddy DNS records in place and the site up: `make https` (`scripts/prod/https`). It checks DNS and `LETSENCRYPT_EMAIL`, rehearses against staging, gets the real certificate, restarts nginx, and installs the renewal cron. The one manual step left is adding `https://christian-revain-hall.com` as an authorized JavaScript origin in the Google console.

Security group: inbound **443** must be open (as well as 80).

- **Cost: free.** Let's Encrypt certificates are free and renew automatically every 60–90 days. Don't buy GoDaddy's SSL add-on. AWS's free certificates (ACM) only work behind a load balancer or CloudFront, which costs around $16+/month, so they're overkill for one box.
- **`www`:** not required, but some people type it. Make the bare domain canonical and **301-redirect `www` to it**. That costs nothing: one GoDaddy DNS record, plus `www` on the same certificate.

### GoDaddy DNS (done, checked 2026-12-01)

The records as GoDaddy shows them:

| Type | Name | Data | TTL | Notes |
|---|---|---|---|---|
| A | `@` | `3.132.194.70` | 600 seconds | The Elastic IP. Needed for certbot. |
| CNAME | `www` | `christian-revain-hall.com.` | 1 hour | Needed for certbot; nginx 301s `www` to the bare domain. |
| NS | `@` | `ns11.domaincontrol.com.` | 1 hour | GoDaddy nameservers (fixed) |
| NS | `@` | `ns12.domaincontrol.com.` | 1 hour | GoDaddy nameservers (fixed) |
| SOA | `@` | Primary nameserver: `ns11.domaincontrol.com.` | 1 hour | Fixed |
| CNAME | `pay` | `paylinks.commerce.godaddy.com.` | 1 hour | GoDaddy default (payment links); unused |
| CNAME | `_domainconnect` | `_domainconnect.gd.domaincontrol.com.` | 1 hour | GoDaddy default (Domain Connect); leave it |

Both have to resolve before certbot can issue the certificate for both names.

## Stage 2.5: Bring Salt back (optional)

The states, pillar and configs already live in the private `saltstates` repo, so they stay there rather than moving into this one. When it's time:
- Update the states to describe today's box: Docker + Compose plugin, swap, `make`, unattended-upgrades, the deploy user, cron jobs (cert renewal, backups).
- Have them run `scripts/prod/first-start` (or `make deploy`) for the app itself.
- Then a rebuilt box is `salt-call --local state.apply` away, which is a natural step before Terraform (Stage 5/6, `user_data` can do the first `salt-call`).

### Hardening

- [x] SSH: key-only, from your IP only (plus the EC2 Instance Connect range), checked 2026-12-01. Later: **SSM Session Manager** and close port 22 entirely (needs an instance IAM role; a step toward Terraform).
- [ ] `unattended-upgrades` for OS security patches.
- [ ] **Backups.** Either:
  - a nightly `pg_dump` from the db container to S3 via cron (`make backup-db`), or
  - EBS snapshots on a schedule (AWS Data Lifecycle Manager).

  Test a restore once.
- [x] The `TEST DJ CONFIG` print (it includes the database password) only runs with `DEBUG` on.

## Stage 3: One-command deploys, then push-to-deploy

1. [x] `make deploy` on the box is the whole deploy (since Stage 4: pull prebuilt images).
2. [ ] A GitHub Actions `deploy.yml`, triggered on push to `master` once CI and the images are done:
   - It runs `make deploy` on the box over SSH. The key and host are stored as repo secrets, and the key is a deploy-only user.
   - It's the same command you'd run by hand, just triggered automatically.

## Stage 4: Build in CI, the box only pulls (built 2026-12-01)

- [x] `.github/workflows/images.yml` builds `blunderproof-server`, `blunderproof-db` and `blunderproof-nginx` (with the built client inside, multi-stage `Dockerfile-nginx`). Pushes to **GHCR** on `master`, tagged with the commit's first 12 characters and `latest`. On `develop` and PRs it only builds, to catch broken Dockerfiles early.
- [x] `docker-compose.prod.yml` is standalone (not stacked on the base, so dev's files stay as they were): `image:` with `${IMAGE_TAG}`, no builds, no code mounts, no client service. `scripts/check-compose-sync` (in the Scripts CI workflow) checks its copied settings still match the base.
- [x] `make deploy` = `scripts/prod/deploy`: git pull, wait for that commit's images, set `IMAGE_TAG` in `.env`, pull, restart, migrate, check. Rollback: `scripts/prod/deploy --tag <12 chars>`.
- [x] Guest mode moved to a runtime server setting (`GUEST_MODE_ENABLED`), since the client is no longer built on the box.
- [x] The three GHCR packages (`blunderproof-server`, `-db`, `-nginx`) are **public** (2026-12-01), so the box pulls without logging in. Safe: the repo is public and no secrets are in the images (`.env` stays out via `.dockerignore`).
- [ ] Prune old image versions on GHCR now and then (or a cleanup workflow keeping the last ~10).

The box no longer compiles anything: deploys take about a minute, the memory problem goes away, and the 2 GB box stays enough.

## Stage 5: Terraform, adopting what already exists

Terraform doesn't require a new machine. **`terraform import`** adopts existing resources so they're managed as code from then on:

- `aws_instance` (this box), `aws_eip` (`3.132.194.70`), `aws_security_group`, `aws_ebs_volume`
- DNS: GoDaddy has a Terraform provider (community-maintained). Alternatively move only DNS hosting to Route 53 (about $0.50/month per zone) by pointing GoDaddy's nameservers at it, and keep the registration at GoDaddy.
- an S3 bucket for Terraform state (with locking), plus the backup bucket from Stage 2

Run `terraform plan` until it shows **no changes**. At that point the code exactly describes the live setup. After that, changes such as security group rules, the IAM role for SSM, or backup policies go through Terraform.

## Stage 6: Replace the box (when you want to)

With everything in code:
1. Terraform creates a new instance. Use a current type (t3.small or larger) with Docker and the repo installed at first boot (`user_data`), and Postgres data on its own EBS volume.
2. Restore the latest backup, test it at the temporary IP, then move the Elastic IP to it. DNS doesn't change.
3. Snapshot the old instance and terminate it.

## Order of work

| # | Task | Where |
|---|---|---|
| 1 | EBS snapshot + inventory (Stage 0) | You, on AWS / the box |
| 2 | Compose v2 install, prod ports, `make deploy` | Repo (Claude) |
| 3 | First prod run with scripts (Stage 1) | You, on the box |
| 4 | certbot + nginx 443 + Django proxy header (Stage 2) | Repo (Claude), then you run it |
| 5 | Backups + `make backup-db` | Repo, then you schedule it on the box |
| 6 | Push-to-deploy workflow (Stage 3) | Repo |
| 7 | GHCR images (Stage 4) | Repo |
| 8 | Terraform import (Stage 5) | Repo + you (AWS credentials) |

## Decisions

- DNS is at GoDaddy; it stays there for now (Route 53 is optional at Stage 5).
- The Salt setup is backed up in the private `saltstates` repo (2026-12-01) and stays there; Stage 2.5 updates it.
- `www` 301-redirects to `christian-revain-hall.com`.
- HTTPS via Let's Encrypt (free).

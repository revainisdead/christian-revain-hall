# BlunderProof

**Chess training that shows you *why*.** Engines tell you the best move. BlunderProof shows where every piece can go, who controls each square, which of your pieces are in danger, and how a fight plays out, so you build the picture a strong player sees.

Live at **https://christian-revain-hall.com**

> **Fair play:** BlunderProof is for training only. Using it for assistance during any
> live game, on Chess.com, Lichess, over the board, or anywhere else, is prohibited.
> See [FAIR_PLAY.md](FAIR_PLAY.md).

## Training tools

| Tool | What it shows |
|---|---|
| **Move preview** | Select a piece and see every square it can reach, with the pieces it can capture marked. |
| **Attacker bubbles** | Green and red bubbles count how many of your pieces and theirs attack each square. |
| **Pieces under attack** | Your threatened pieces, most urgent first: attackers vs defenders, and what you stand to lose. |
| **Battle board** | Play out the captures on a square and see the board once the fight is over. |

## Stack

| | |
|---|---|
| Client | Vue 3 + Quasar (Vite, TypeScript, `<script setup>`), in `client/` |
| Server | Django 5.2 + Django REST Framework, python-chess for the rules, in `server/` |
| Database | PostgreSQL |
| Auth | Google sign-in (session cookies; JWT endpoints too) |
| Run | Docker Compose: `docker-compose.yml` (base) + `docker-compose.override.yml` (dev, automatic) or `docker-compose.prod.yml` (prod, via `COMPOSE_FILE` in `.env`) |

## Local development

```bash
cp .env.example .env        # then set SECRET_KEY (see the comment in the file)
make dev                    # build, start in the background, follow logs
make migrate
make seed                   # dev superuser + a demo game
make help                   # every shortcut
```

- Client (Quasar dev server): http://127.0.0.1:8007
- API (Django): http://127.0.0.1:8008

## Checks

```bash
make ci                     # Django check, migrations check, flake8, pip check, pytest, client lint
make e2e                    # Playwright on a production build
```

GitHub Actions runs the same on every push to `develop` and `master` (`.github/workflows/`).

## Deploying

The prod box runs the same compose files with `COMPOSE_FILE` set in its `.env`.

```bash
make deploy                 # on the box: git pull + rebuild + restart + migrate
make prod-check             # containers up, site and API answering
```

The one-time setup of a box is `scripts/prod/first-start`. See [plans/prod-update-plan.md](plans/prod-update-plan.md) and [plans/deploy-plan.md](plans/deploy-plan.md).

## Project docs

- [CLAUDE.md](CLAUDE.md): layout, conventions and commands in one place
- [plans/](plans/): design and work plans (training tools, UI, data, backend, deploy, prod)
- [FAIR_PLAY.md](FAIR_PLAY.md): the fair-play policy

## Links

- GitHub: https://github.com/revainisdead
- LinkedIn: https://linkedin.com/in/christianhall8

## Contact

> christian-revain-hall@gmail.com

## Credits

Chess piece and board artwork: Cburnett chess set by JohnPablok, based on the Cburnett pieces by Colin M.L. Burnett, CC BY-SA 3.0 (`client/public/JohnPablok Cburnett Chess set/LICENSE.txt`).

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE). Third-party components keep their own licenses (listed there).

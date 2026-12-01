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

## Running it locally

```bash
cp .env.example .env        # then set SECRET_KEY
make dev                    # start everything
make help                   # all shortcuts
```

Then open http://127.0.0.1:8007. To work on it: [CONTRIBUTING.md](CONTRIBUTING.md) (setup, how to contribute, checks, deploying).

## Links

- GitHub: https://github.com/revainisdead
- LinkedIn: https://linkedin.com/in/christianhall8

## Contact

> christian-revain-hall@gmail.com

## Credits

Chess piece and board artwork: Cburnett chess set by JohnPablok, based on the Cburnett pieces by Colin M.L. Burnett, CC BY-SA 3.0 (`client/public/JohnPablok Cburnett Chess set/LICENSE.txt`).

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE). Third-party components keep their own licenses (listed there).

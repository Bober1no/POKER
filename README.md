# ✦ STARDUST — Texas Hold'em at the Edge of the Void

A fully playable **3D Texas Hold'em** poker game built in vanilla HTML, CSS, and
JavaScript — no build step, no frameworks, no dependencies. Just open
`index.html` in a modern browser and play.

You take a seat at an astral table suspended in the void: deep violet velvet,
gold filigree, a living starfield and drifting nebula. One human against 2–4
**celestial AI personas**, each with its own playing style and a unique
**Astral Power**.

## Play

Open `index.html` in any modern desktop browser (Chrome, Edge, Firefox, Safari).
No server required.

From the start screen choose your name, number of opponents (2–4), starting
stakes, and your **Astral Power**, then *Enter the Table*.

### Controls
- **Fold / Check / Call / Raise** — standard betting actions.
- **Raise shaper** — slider + quick buttons (½ Pot, Pot, 2× Pot, All-In).
- **Power** — your one-use special ability (see below).
- Top-right: toggle **sound** (♪) and open the **menu** (⚙).

## The game
- Full Texas Hold'em: pre-flop → flop → turn → river → showdown.
- Proper blind structure (escalating), pot & side-pot tracking, all-in handling.
- A complete hand evaluator (royal flush → high card) with kicker resolution.
- Win/loss detection, chip redistribution, eliminations, and a tournament that
  ends when you bust everyone — or the void claims you.
- End-of-round summary showing every hand, the board, the winner, and chip swings.

## The celestial opponents
Each bot reasons from real **Monte-Carlo hand equity**, pot odds, and a distinct
personality, with a visible "thinking" state before it acts:

| Persona | Style | Astral Power |
|---|---|---|
| 🪐 **Atlas**, the Monolith | Tight & patient — folds the galaxy, then crushes you | **Mind's Eye** (reads an opponent) |
| ✦ **Vega**, the Calculator | Pure pot-odds mathematician | **Oracle** (foresees the next card) |
| ☾ **Nyx**, the Veilweaver | Deceptive, high-bluff | **Eclipse Veil** (cloaks her stack) |
| ☄ **Ares**, the Comet | Relentless aggression | **Fate's Hand** (redraws a card) |

## Astral Powers (special abilities)
You choose **one** power at the start, usable **once per game**. Availability is
shown on your pod and the action bar.

- **👁 Mind's Eye** — reveal every opponent's hole cards for the rest of the hand.
- **🔮 Oracle** — reveal every community card still to come this hand.
- **✷ Fate's Hand** — discard and redraw both of your hole cards.

Each AI also wields its own power and will spend it strategically — watch for the
shockwave and the glow on their pod.

## Project structure
```
index.html        # markup + atmosphere layers + script load order
css/style.css     # the entire astral-noir aesthetic
js/deck.js        # cards, deck, shuffle
js/evaluator.js   # best 5-of-7 hand evaluation + comparison
js/ai.js          # Monte-Carlo equity, personalities, decisions
js/abilities.js   # Astral Power definitions
js/sound.js       # Web Audio synthesised sound design (no asset files)
js/renderer.js    # 3D DOM cards/chips, deal/flip/chip animations, FX
js/game.js        # state machine: betting, side pots, showdown, flow
js/main.js        # start screen + bootstrap
```

Built with care so every pixel and interaction feels intentional.

# GBF Poker Helper

A Chrome extension for Granblue Fantasy's Poker mini-game that tracks the deck and calculates real-time probabilities for the Double Up challenge.

## Game Mechanics — Double Up

The Double Up is a bonus round in GBF Poker where you are shown a card and must predict whether the next drawn card will be **Higher**, **Lower**, or the **Same (Draw)**.

- The game uses a single standard 52-card deck per session (4 suits × 13 values).
- Card values run from **1 (Ace)** to **13 (King)**. Ace is treated as the **highest** card — no card beats it, and all non-Aces rank below it.
  - Jack = 11, Queen = 12, King = 13
- Each round, two cards are drawn and removed from the deck: the focus card (shown to the player) and the result card (the next drawn card).
- The deck is **not reshuffled** between rounds within a winning streak — cards already drawn stay out of the deck, giving you progressively more accurate probability information as the streak continues.
- The session ends and the deck resets when you **lose** or choose to **retire** (cash out).

## What This Extension Does

The extension monitors GBF's network traffic through the Chrome DevTools panel and intercepts the Double Up API responses. It uses the card data returned by the game server to:

1. **Track the deck** — removes seen cards from its internal copy of the 52-card deck as they appear.
2. **Calculate probabilities** — after each round, computes the percentage chance of drawing a Higher, Lower, or Equal card based on the cards still remaining in the deck.
3. **Display results** — shows the three probability values in real time in the DevTools panel.

### Deck Lifecycle

| Event | What happens |
|---|---|
| First `poker_double_start` | Deck is initialized (full 52 cards) and the opening card is removed. |
| Subsequent `poker_double_start` (winning streak) | Deck is **not** reset; only the new focus card is tracked if needed. |
| `poker_double_result` (win or draw) | Both the focus card and the result card are removed from the deck; probabilities are recalculated. |
| `poker_double_result` (lose) | Session ends; deck resets for the next game. |
| `poker_double_retire` | Player cashes out; deck resets for the next game. |

### Probability Calculation

Given the current focus card with value *V* and the remaining deck:

- **Higher** — counts all remaining cards with a value greater than *V*. Aces (value 1) are always counted as higher than any non-Ace card.
- **Lower** — counts all remaining cards with a value less than *V*, excluding Aces.
- **Draw** — the remainder: `100% − Higher% − Lower%`, representing cards with the same value as *V*.

All probabilities are shown as percentages rounded to 2 decimal places.

## Features

- Real-time Higher / Draw / Lower probability display
- Full 52-card deck tracking across an entire winning streak
- Automatic deck reset on loss or retire
- Activity log in the panel showing each card drawn and deck update
- Only activates on `game.granbluefantasy.jp`

## Installation

1. Clone or download this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the repository folder.
5. Open the GBF Poker page in Chrome.
6. Open Chrome DevTools (`F12`), and navigate to the **GBF Poker Helper** panel tab.

The panel will automatically start listening for Double Up network activity once opened.

## Project Structure

```
gbfpokerhelper_background.js   — Service worker; restricts the extension to the GBF domain
manifest.json                  — Chrome Extension Manifest V3 configuration
html/
  gbfpokerhelper_devtools.html — DevTools page entry point
  gbfpokerhelper_panel.html    — The visible panel UI (probabilities + log)
js/
  gbfpokerhelper_devtools.js   — Core logic: network listener, deck tracking, probability engine
images/                        — Extension icons (16, 32, 48, 128 px)
```

## License

MIT
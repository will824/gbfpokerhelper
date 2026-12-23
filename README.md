# GBF Poker Helper

https://chromewebstore.google.com/detail/gbf-poker-helper/cihlfiablcjbjlkkjeoffllogieggbgm?authuser=0&hl=es-419

A Chrome extension for Granblue Fantasy's Poker mini-game that assists with both the main hand (deal phase) and the Double Up bonus round.

- **Deal phase** — evaluates all 32 possible hold combinations and ranks them by Expected Value (EV), so you can make an informed hold decision before drawing.
- **Double Up phase** — tracks every card drawn throughout a winning streak and recalculates the true Higher / Lower / Draw probabilities in real time.

## Game Mechanics — Deal Phase

Each round of GBF Poker begins with a **deal**: the player is dealt 5 cards from a 53-card deck (52 standard + 1 Joker). The player selects which cards to **hold**, then draws replacements for the rest. The final 5-card hand is evaluated against the payout table.

- The Joker acts as a **universal wild card** — it can substitute for any card to complete the best possible hand.
- Ace plays both **low** (A-2-3-4-5 straight) and **high** (10-J-Q-K-A straight).
- The payout multipliers (relative to the bet amount) are:

| Hand | Multiplier |
|---|---|
| Royal Straight Flush | ×250 |
| Five of a Kind | ×60 |
| Straight Flush | ×25 |
| Four of a Kind | ×20 |
| Full House | ×10 |
| Flush | ×4 |
| Straight | ×3 |
| Three of a Kind | ×1 |
| Two Pair | ×1 |
| One Pair | ×0 |
| No Pair | ×0 |

## Game Mechanics — Double Up

The Double Up is a bonus round in GBF Poker where you are shown a card and must predict whether the next drawn card will be **Higher**, **Lower**, or the **Same (Draw)**.

- The game uses a single standard 52-card deck per session (4 suits × 13 values).
- Card values run from **1 (Ace)** to **13 (King)**. Ace is treated as the **highest** card — no card beats it, and all non-Aces rank below it.
  - Jack = 11, Queen = 12, King = 13
- Each round, two cards are drawn and removed from the deck: the focus card (shown to the player) and the result card (the next drawn card).
- The deck is **not reshuffled** between rounds within a winning streak — cards already drawn stay out of the deck, giving you progressively more accurate probability information as the streak continues.
- The session ends and the deck resets when you **lose** or choose to **retire** (cash out).

## What This Extension Does

The extension monitors GBF's network traffic through the Chrome DevTools panel and intercepts poker API responses. It uses the card data returned by the game server to:

### Deal Phase

1. **Detect the deal** — reads the 5 dealt cards from the `poker_deal` response.
2. **Evaluate hold combinations** — tests all 32 possible hold patterns (2⁵) by computing the EV of each against the 48-card remaining deck.
3. **Rank recommendations** — displays the top hold combinations sorted by EV descending, so you can immediately see the highest-value play.

### Double Up Phase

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

### Expected Value Calculation

For a given hold pattern, EV is the average multiplier across every possible draw outcome:

$$EV = \frac{\sum_{\text{all draw combos}} \text{multiplier}(\text{final hand})}{\text{number of combos}}$$

- The drawable pool is always the 53-card deck **minus the 5 dealt cards** (48 or fewer cards), so drawn-card exclusion is exact.
- All 32 hold patterns (hold-none through hold-all) are evaluated and ranked.
- Joker is handled as a full wild card during both hand evaluation and EV enumeration.

## Features

**Deal Phase**
- Hold recommendations ranked by Expected Value (EV) for all 32 hold combinations
- Full hand evaluator supporting all 11 hand types (Royal Straight Flush → No Pair)
- Joker handled as a universal wild card in both evaluation and EV calculation
- EV computed against the correct 48-card remaining deck (dealt cards excluded)

**Double Up Phase**
- Real-time Higher / Draw / Lower probability display
- Full 52-card deck tracking across an entire winning streak
- Automatic deck reset on loss, retire, or new deal
- Activity log in the panel showing each card drawn and deck update

**General**
- Only activates on `game.granbluefantasy.jp`
- No game interaction — reads network responses only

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
gbfpokerhelper_background.js      — Service worker; restricts the extension to the GBF domain
manifest.json                     — Chrome Extension Manifest V3 configuration
html/
  gbfpokerhelper_devtools.html    — DevTools page entry point
  gbfpokerhelper_panel.html       — The visible panel UI (recommendations + probabilities + log)
js/
  gbfpokerhelper_devtools.js      — Core logic: network listener, deck tracking, probability engine
  gbfpokerhelper_handevaluator.js — Hand evaluator and EV calculator for the deal phase
images/                           — Extension icons (16, 32, 48, 128 px)
```

## License

MIT

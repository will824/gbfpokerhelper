// GBF Poker Helper — 5-Card Hand Evaluator
// Pure functions only: no browser/DOM/extension dependencies.
// Card encoding: "{suit}_{rank}"  (e.g. "2_1" = Ace of Hearts)
//   suit:  1=Spades  2=Hearts  3=Diamonds  4=Clubs
//   rank:  1=Ace  2-10=pip  11=Jack  12=Queen  13=King
//   Joker: "99_99"

const HAND_NAMES = {
    1:  'Royal Straight Flush',
    2:  'Five of a Kind',
    3:  'Straight Flush',
    4:  'Four of a Kind',
    5:  'Full House',
    6:  'Flush',
    7:  'Straight',
    8:  'Three of a Kind',
    9:  'Two Pair',
    10: 'One Pair',
    11: 'No Pair'
};

// Multipliers for the 1000-chip (max) bet.
const HAND_MULTIPLIERS = {
    1: 250, 2: 60, 3: 25, 4: 20, 5: 10,
    6: 4,   7: 3,  8: 1,  9: 1, 10: 0, 11: 0
};

// Full 53-card deck: 52 standard + 1 Joker
const FULL_DECK_53 = (() => {
    const deck = [];
    for (let s = 1; s <= 4; s++) {
        for (let r = 1; r <= 13; r++) {
            deck.push(`${s}_${r}`);
        }
    }
    deck.push('99_99');
    return deck;
})();

const SUIT_SYMBOLS = { 1: '\u2660', 2: '\u2665', 3: '\u2666', 4: '\u2663' }; // ♠ ♥ ♦ ♣
const RANK_LABELS  = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

/**
 * Returns a short display string for a card code.
 * e.g. "2_1" → "A♥",  "1_10" → "10♠",  "99_99" → "🃏"
 */
function cardToDisplay(code) {
    if (code === '99_99') return '\uD83C\uDCCF'; // 🃏
    const [s, r] = code.split('_').map(Number);
    const rankLabel = RANK_LABELS[r] || String(r);
    return rankLabel + SUIT_SYMBOLS[s];
}

/**
 * Parses a card code into { joker, suit, rank }.
 */
function parseCard(code) {
    if (code === '99_99') return { joker: true, suit: null, rank: null };
    const [s, r] = code.split('_').map(Number);
    return { joker: false, suit: s, rank: r };
}

function makeResult(handId) {
    return { handId, handName: HAND_NAMES[handId], multiplier: HAND_MULTIPLIERS[handId] };
}

/**
 * Returns true if the sorted rank array forms a valid straight.
 * Handles both Ace-low (A-2-3-4-5) and Ace-high (10-J-Q-K-A).
 */
function isStraightRanks(sorted) {
    if (new Set(sorted).size !== 5) return false;
    if (sorted[4] - sorted[0] === 4) return true; // normal consecutive
    // Ace-high: sorted as [1, 10, 11, 12, 13]
    return sorted[0] === 1 && sorted[1] === 10 &&
           sorted[2] === 11 && sorted[3] === 12 && sorted[4] === 13;
}

/**
 * Evaluates a 5-card hand with no Jokers.
 * @param {Array<{suit,rank}>} parsed - array of 5 parsed non-joker cards
 */
function evaluateNoJoker(parsed) {
    const ranks  = parsed.map(c => c.rank).sort((a, b) => a - b);
    const suits  = parsed.map(c => c.suit);
    const isFlush    = suits.every(s => s === suits[0]);
    const isStraight = isStraightRanks(ranks);

    const rankCounts = {};
    for (const r of ranks) rankCounts[r] = (rankCounts[r] || 0) + 1;
    const counts = Object.values(rankCounts).sort((a, b) => b - a);

    if (isFlush && isStraight) {
        // Royal Straight Flush: A-10-J-Q-K (sorted [1,10,11,12,13])
        if (ranks[0] === 1 && ranks[1] === 10) return makeResult(1);
        return makeResult(3); // Straight Flush
    }
    if (counts[0] === 4) return makeResult(4); // Four of a Kind
    if (counts[0] === 3 && counts[1] === 2) return makeResult(5); // Full House
    if (isFlush)    return makeResult(6); // Flush
    if (isStraight) return makeResult(7); // Straight
    if (counts[0] === 3) return makeResult(8); // Three of a Kind
    if (counts[0] === 2 && counts[1] === 2) return makeResult(9); // Two Pair
    if (counts[0] === 2) return makeResult(10); // One Pair
    return makeResult(11); // No Pair
}

/**
 * Evaluates a 5-card hand. Handles Jokers as universal wilds.
 * @param {string[]} cards - array of 5 card code strings
 * @returns {{ handId, handName, multiplier }}
 */
function evaluateHand(cards) {
    const parsed     = cards.map(parseCard);
    const jokerCount = parsed.filter(c => c.joker).length;

    if (jokerCount === 0) return evaluateNoJoker(parsed);

    const nonJokerCards  = cards.filter(c => c !== '99_99');
    const nonJokerParsed = nonJokerCards.map(parseCard);

    // Five of a Kind: needs (jokerCount + maxSameRank) >= 5
    if (nonJokerParsed.length > 0) {
        const rankCounts = {};
        for (const p of nonJokerParsed) rankCounts[p.rank] = (rankCounts[p.rank] || 0) + 1;
        const maxCount = Math.max(...Object.values(rankCounts));
        if (maxCount + jokerCount >= 5) return makeResult(2);
    }

    // Brute-force: substitute each joker with every possible card and take the best result.
    // 52 candidates per joker → 52 calls for 1 joker, 2704 for 2 jokers (both fast).
    let bestHandId = 11;

    function trySubstitutions(depth, currentCards) {
        if (depth === jokerCount) {
            const result = evaluateNoJoker(currentCards.map(parseCard));
            if (result.handId < bestHandId) bestHandId = result.handId;
            return;
        }
        for (let s = 1; s <= 4; s++) {
            for (let r = 1; r <= 13; r++) {
                if (bestHandId === 1) return; // Can't beat Royal Straight Flush
                trySubstitutions(depth + 1, [...currentCards, `${s}_${r}`]);
            }
        }
    }

    trySubstitutions(0, nonJokerCards);
    return makeResult(bestHandId);
}

/**
 * Computes the Expected Value for a given hold pattern.
 * EV is expressed as a multiplier relative to the 1000-chip bet.
 *
 * @param {number[]} heldIndices - 0-based indices of cards to hold (e.g. [0, 2, 4])
 * @param {string[]} dealtCards  - array of exactly 5 card code strings
 * @returns {number} EV as a floating-point multiplier
 */
function computeEV(heldIndices, dealtCards) {
    const heldCards = heldIndices.map(i => dealtCards[i]);
    const drawCount = 5 - heldCards.length;

    if (drawCount === 0) {
        return { ev: evaluateHand(heldCards).multiplier, evaluations: 1 };
    }

    // 53-card deck minus the 5 dealt cards = 48 remaining
    const remaining = FULL_DECK_53.filter(c => !dealtCards.includes(c));

    let totalMultiplier = 0;
    let comboCount      = 0;

    function combine(start, chosen) {
        if (chosen.length === drawCount) {
            totalMultiplier += evaluateHand([...heldCards, ...chosen]).multiplier;
            comboCount++;
            return;
        }
        for (let i = start; i < remaining.length; i++) {
            chosen.push(remaining[i]);
            combine(i + 1, chosen);
            chosen.pop();
        }
    }

    combine(0, []);
    return { ev: comboCount > 0 ? totalMultiplier / comboCount : 0, evaluations: comboCount };
}

/**
 * Evaluates all 32 hold combinations and returns the top N sorted by EV (descending).
 *
 * @param {string[]} dealtCards - array of exactly 5 card code strings
 * @param {number}   topN       - number of recommendations to return (default 3)
 * @returns {Array<{ heldIndices, heldCards, ev, currentHand }>}
 */
function getTopRecommendations(dealtCards, topN = 3) {
    const results = [];
    let totalEvaluations = 0;
    const t0 = performance.now();

    for (let mask = 0; mask < 32; mask++) {
        const heldIndices = [];
        for (let i = 0; i < 5; i++) {
            if (mask & (1 << i)) heldIndices.push(i);
        }
        const { ev, evaluations } = computeEV(heldIndices, dealtCards);
        totalEvaluations += evaluations;
        const heldCards  = heldIndices.map(i => dealtCards[i]);
        // currentHand is only meaningful when all 5 cards are held (mask = 31)
        const currentHand = (heldCards.length === 5) ? evaluateHand(heldCards) : null;
        results.push({ heldIndices, heldCards, ev, currentHand });
    }

    results.sort((a, b) => b.ev - a.ev);
    const elapsedMs = performance.now() - t0;
    return { recommendations: results.slice(0, topN), totalEvaluations, elapsedMs };
}

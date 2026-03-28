// GBF Poker Helper — 5-Card Hand Evaluator
// Pure functions only: no browser/DOM/extension dependencies.
// Card encoding: "{suit}_{rank}"  (e.g. "2_1" = Ace of Hearts)
//   suit:  1=Spades  2=Hearts  3=Diamonds  4=Clubs
//   rank:  1=Ace  2-10=pip  11=Jack  12=Queen  13=King
//   Joker: "99_99"
//
// Internally cards are stored as integers: suit*100 + rank  (e.g. 205 = 2♥5)
// Joker = 9999.  This avoids string splitting inside the hot evaluation loop.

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

const JOKER_INT = 9999;

// Full 53-card deck as integers (suit*100+rank, plus 9999 for Joker)
const FULL_DECK_53_INT = (() => {
    const deck = [];
    for (let s = 1; s <= 4; s++) {
        for (let r = 1; r <= 13; r++) {
            deck.push(s * 100 + r);
        }
    }
    deck.push(JOKER_INT);
    return deck;
})();

const SUIT_SYMBOLS = { 1: '\u2660', 2: '\u2665', 3: '\u2666', 4: '\u2663' }; // ♠ ♥ ♦ ♣
const RANK_LABELS  = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

/** Convert API card code string to internal integer. */
function codeToInt(code) {
    if (code === '99_99') return JOKER_INT;
    const u = code.indexOf('_');
    return parseInt(code, 10) * 100 + parseInt(code.slice(u + 1), 10);
}

/**
 * Returns a short display string for a card code.
 * e.g. "2_1" -> "A\u2665",  "1_10" -> "10\u2660",  "99_99" -> "\uD83C\uDCCF"
 */
function cardToDisplay(code) {
    if (code === '99_99') return '\uD83C\uDCCF'; // 🃏
    const [s, r] = code.split('_').map(Number);
    const rankLabel = RANK_LABELS[r] || String(r);
    return rankLabel + SUIT_SYMBOLS[s];
}

function makeResult(handId) {
    return { handId, handName: HAND_NAMES[handId], multiplier: HAND_MULTIPLIERS[handId] };
}

/**
 * Returns true if the sorted rank array forms a valid straight.
 * Handles both Ace-low (A-2-3-4-5) and Ace-high (10-J-Q-K-A).
 */
function isStraightRanks(r0, r1, r2, r3, r4) {
    // All 5 ranks already sorted ascending and guaranteed distinct (checked by caller).
    if (r4 - r0 === 4) return true;
    // Ace-high: [1, 10, 11, 12, 13]
    return r0 === 1 && r1 === 10 && r2 === 11 && r3 === 12 && r4 === 13;
}

/**
 * Evaluates a 5-card hand given as 5 integers (no Jokers).
 * Returns hand id (1=best .. 11=worst).
 */
function evaluateNoJokerInt(c0, c1, c2, c3, c4) {
    // Extract suits and ranks
    const s0 = (c0 / 100) | 0, r0 = c0 % 100;
    const s1 = (c1 / 100) | 0, r1 = c1 % 100;
    const s2 = (c2 / 100) | 0, r2 = c2 % 100;
    const s3 = (c3 / 100) | 0, r3 = c3 % 100;
    const s4 = (c4 / 100) | 0, r4 = c4 % 100;

    const isFlush = s0 === s1 && s1 === s2 && s2 === s3 && s3 === s4;

    // Sort ranks
    let a = r0, b = r1, c = r2, d = r3, e = r4;
    if (a > b) { let t = a; a = b; b = t; }
    if (c > d) { let t = c; c = d; d = t; }
    if (a > c) { let t = a; a = c; c = t; }
    if (b > d) { let t = b; b = d; d = t; }
    if (b > c) { let t = b; b = c; c = t; }
    if (a > e) { let t = a; a = e; e = t; }  // insertion-sort last
    if (b > e) { let t = b; b = e; e = t; }
    if (c > e) { let t = c; c = e; e = t; }
    if (d > e) { let t = d; d = e; e = t; }

    // Duplicate check & straight
    const allDistinct = a !== b && b !== c && c !== d && d !== e;
    const isStraight  = allDistinct && isStraightRanks(a, b, c, d, e);

    if (isFlush && isStraight) {
        return (a === 1 && b === 10) ? 1 : 3; // Royal or Straight Flush
    }

    // Count ranks using sorted array (faster than a hash for 5 cards)
    // Groups: find runs of equal ranks
    let cnt0 = 1, cnt1 = 0, cnt2 = 0, cnt3 = 0, groups = 1;
    const ranks = [a, b, c, d, e];
    for (let i = 1; i < 5; i++) {
        if (ranks[i] === ranks[i - 1]) {
            ranks[groups - 1]; // just counting
        } else {
            groups++;
        }
    }
    // Count multiplicities directly from sorted array
    let i = 0;
    const cnts = [];
    while (i < 5) {
        let j = i;
        while (j < 5 && ranks[j] === ranks[i]) j++;
        cnts.push(j - i);
        i = j;
    }
    cnts.sort((x, y) => y - x);
    const top = cnts[0], second = cnts[1] || 0;

    if (top === 4) return 4; // Four of a Kind
    if (top === 3 && second === 2) return 5; // Full House
    if (isFlush) return 6;
    if (isStraight) return 7;
    if (top === 3) return 8; // Three of a Kind
    if (top === 2 && second === 2) return 9; // Two Pair
    if (top === 2) return 10; // One Pair
    return 11; // No Pair
}

/**
 * Evaluates a 5-card hand given as integer codes. Handles Jokers as universal wilds.
 * @param {number[]} cards5 - array of exactly 5 integer card codes
 * @returns {{ handId, handName, multiplier }}
 */
function evaluateHandInt(cards5) {
    let jokerCount = 0;
    const nonJokers = [];
    for (let i = 0; i < 5; i++) {
        if (cards5[i] === JOKER_INT) jokerCount++;
        else nonJokers.push(cards5[i]);
    }

    if (jokerCount === 0) {
        return makeResult(evaluateNoJokerInt(cards5[0], cards5[1], cards5[2], cards5[3], cards5[4]));
    }

    // Five of a Kind check: jokerCount + max same rank >= 5
    const rankCnts = {};
    for (const c of nonJokers) {
        const r = c % 100;
        rankCnts[r] = (rankCnts[r] || 0) + 1;
    }
    let maxRankCnt = 0;
    for (const k in rankCnts) if (rankCnts[k] > maxRankCnt) maxRankCnt = rankCnts[k];
    if (maxRankCnt + jokerCount >= 5) return makeResult(2);

    // Brute-force substitution
    let bestId = 11;
    const n = nonJokers.length; // 4 or 3

    if (jokerCount === 1) {
        const a = nonJokers[0], b2 = nonJokers[1], c2 = nonJokers[2], d2 = nonJokers[3];
        for (let s = 1; s <= 4; s++) {
            for (let r = 1; r <= 13; r++) {
                if (bestId === 1) break;
                const sub = s * 100 + r;
                const id = evaluateNoJokerInt(a, b2, c2, d2, sub);
                if (id < bestId) bestId = id;
            }
            if (bestId === 1) break;
        }
    } else {
        // 2+ jokers: general path (rare, still fast: 52^2 = 2704 iterations)
        function trySubstitutions(depth, current) {
            if (depth === jokerCount) {
                const id = evaluateNoJokerInt(current[0], current[1], current[2], current[3], current[4]);
                if (id < bestId) bestId = id;
                return;
            }
            for (let s = 1; s <= 4; s++) {
                for (let r = 1; r <= 13; r++) {
                    if (bestId === 1) return;
                    current.push(s * 100 + r);
                    trySubstitutions(depth + 1, current);
                    current.pop();
                }
            }
        }
        trySubstitutions(0, [...nonJokers]);
    }

    return makeResult(bestId);
}

/**
 * Computes the Expected Value for a given hold pattern.
 * EV is expressed as a multiplier relative to the 1000-chip bet.
 *
 * @param {number[]} heldIndices - 0-based indices of cards to hold (e.g. [0, 2, 4])
 * @param {number[]} dealtInts   - array of exactly 5 integer card codes
 * @param {number[]} remainingInts - pre-filtered array of drawable integer card codes
 * @returns {{ ev: number, evaluations: number }}
 */
function computeEV(heldIndices, dealtInts, remainingInts) {
    const heldCards = heldIndices.map(i => dealtInts[i]);
    const drawCount = 5 - heldCards.length;

    if (drawCount === 0) {
        return { ev: evaluateHandInt(heldCards).multiplier, evaluations: 1 };
    }

    const rem = remainingInts;
    const remLen = rem.length;
    let totalMultiplier = 0;
    let comboCount = 0;

    // Inline combination enumeration for each draw count to avoid
    // recursive call overhead on the hot path.
    if (drawCount === 1) {
        for (let i = 0; i < remLen; i++) {
            const hand = [...heldCards, rem[i]];
            totalMultiplier += evaluateHandInt(hand).multiplier;
            comboCount++;
        }
    } else if (drawCount === 2) {
        for (let i = 0; i < remLen - 1; i++) {
            for (let j = i + 1; j < remLen; j++) {
                const hand = [...heldCards, rem[i], rem[j]];
                totalMultiplier += evaluateHandInt(hand).multiplier;
                comboCount++;
            }
        }
    } else if (drawCount === 3) {
        for (let i = 0; i < remLen - 2; i++) {
            for (let j = i + 1; j < remLen - 1; j++) {
                for (let k = j + 1; k < remLen; k++) {
                    const hand = [...heldCards, rem[i], rem[j], rem[k]];
                    totalMultiplier += evaluateHandInt(hand).multiplier;
                    comboCount++;
                }
            }
        }
    } else if (drawCount === 4) {
        for (let i = 0; i < remLen - 3; i++) {
            for (let j = i + 1; j < remLen - 2; j++) {
                for (let k = j + 1; k < remLen - 1; k++) {
                    for (let l = k + 1; l < remLen; l++) {
                        const hand = [...heldCards, rem[i], rem[j], rem[k], rem[l]];
                        totalMultiplier += evaluateHandInt(hand).multiplier;
                        comboCount++;
                    }
                }
            }
        }
    } else { // drawCount === 5
        for (let i = 0; i < remLen - 4; i++) {
            for (let j = i + 1; j < remLen - 3; j++) {
                for (let k = j + 1; k < remLen - 2; k++) {
                    for (let l = k + 1; l < remLen - 1; l++) {
                        for (let m = l + 1; m < remLen; m++) {
                            const hand = [rem[i], rem[j], rem[k], rem[l], rem[m]];
                            totalMultiplier += evaluateHandInt(hand).multiplier;
                            comboCount++;
                        }
                    }
                }
            }
        }
    }

    return { ev: comboCount > 0 ? totalMultiplier / comboCount : 0, evaluations: comboCount };
}

/**
 * Evaluates all 32 hold combinations and returns the top N sorted by EV (descending).
 *
 * @param {string[]} dealtCards - array of exactly 5 card code strings
 * @param {number}   topN       - number of recommendations to return (default 3)
 * @returns {{ recommendations, totalEvaluations, elapsedMs }}
 */
function getTopRecommendations(dealtCards, topN = 3) {
    const dealtInts = dealtCards.map(codeToInt);
    // Compute remaining deck once (48 cards) to reuse across all masks
    const dealtSet = new Set(dealtInts);
    const remainingInts = FULL_DECK_53_INT.filter(c => !dealtSet.has(c));

    const results = [];
    let totalEvaluations = 0;
    const t0 = performance.now();

    for (let mask = 0; mask < 32; mask++) {
        const heldIndices = [];
        for (let i = 0; i < 5; i++) {
            if (mask & (1 << i)) heldIndices.push(i);
        }
        const { ev, evaluations } = computeEV(heldIndices, dealtInts, remainingInts);
        totalEvaluations += evaluations;
        const heldCards  = heldIndices.map(i => dealtCards[i]);
        const currentHand = (heldIndices.length === 5) ? evaluateHandInt(dealtInts) : null;
        results.push({ heldIndices, heldCards, ev, currentHand });
    }

    results.sort((a, b) => b.ev - a.ev);
    const elapsedMs = performance.now() - t0;
    return { recommendations: results.slice(0, topN), totalEvaluations, elapsedMs };
}

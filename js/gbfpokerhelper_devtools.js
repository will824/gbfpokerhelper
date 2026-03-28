// URL result of every bet in Poker
const URL_DOUBLEUP_START  = "casino_poker/poker_double_start";
const URL_DOUBLEUP_RESULT = "casino_poker/poker_double_result";
const URL_DOUBLEUP_RETIRE = "casino_poker/poker_double_retire";
const URL_POKER_DEAL      = "casino_poker/poker_deal";
const URL_POKER_DRAW      = "casino_poker/poker_draw";

// Constant to translate first number code to suits
const suitsNumbers = {
    "1" : "Spades",
    "2" : "Hearts",
    "3" : "Diamonds",
    "4" : "Clubs"
};

// Constant to translate second number code to card value names
const valueNames = {
    "1": "A (1)", "2": "2", "3": "3", "4": "4", "5": "5", "6": "6", "7": "7",
    "8": "8", "9": "9", "10": "10", "11": "J (11)", "12": "Q (12)", "13": "K (13)"
};


/**
 * Full deck. Please not the game stores the data in a way where:
 * - First number is the suit: 1-Clubs, 2-Hearts, 3-Diamongs, 4-Spades.
 * - Second number is the value: 1,2,3....10, J (11), Q(12) and K (13).
 */
const fullDeck = {
    "1" : ["1_1", "2_1", "3_1", "4_1"],
    "2" : ["1_2", "2_2", "3_2", "4_2"],
    "3" : ["1_3", "2_3", "3_3", "4_3"],
    "4" : ["1_4", "2_4", "3_4", "4_4"],
    "5" : ["1_5", "2_5", "3_5", "4_5"],
    "6" : ["1_6", "2_6", "3_6", "4_6"],
    "7" : ["1_7", "2_7", "3_7", "4_7"],
    "8" : ["1_8", "2_8", "3_8", "4_8"],
    "9" : ["1_9", "2_9", "3_9", "4_9"],
    "10" : ["1_10", "2_10", "3_10", "4_10"],
    "11" : ["1_11", "2_11", "3_11", "4_11"],
    "12" : ["1_12", "2_12", "3_12", "4_12"],
    "13" : ["1_13", "2_13", "3_13", "4_13"],
};

/**
 * Creates the Panel in Devtools
 */
chrome.devtools.panels.create("GBF Poker Helper", null, "/html/gbfpokerhelper_panel.html", function(extensionPanel){

    // To show messages
    let messageTextArea;

    // Mapped to the HTML component of the probabilities
    let probHigherCard;
    let probDrawSameCard;
    let probLowerCard;

    // Mapped to the HTML components for focus card and remaining card count
    let focusCardDisplay;
    let cardsRemainingDisplay;

    // Mapped to the per-value deck tracker cells (keyed by card value 1–13)
    let deckValCells = {};

    // 5-card phase UI elements
    let dealtCardsSection;
    let dealtCardsDisplay;
    let recommendBtn;
    let recommendOutput;
    let drawResultSection;
    let drawResultDisplay;

    // Holds the document of the panel window (needed to create DOM elements)
    let panelDoc = null;

    // Holds the 5 card codes from the most recent poker_deal response
    let currentDealtCards = null;

    // Create a new current deck
    let currentDeck = JSON.parse(JSON.stringify(fullDeck));

    // Flag that stores if its the first turn to perform initialization of deck
    let firstTurn = true;

    // Guard flag: ensures the network listener is only registered once, regardless
    // of how many times the user switches to or from this DevTools panel.
    let networkListenerRegistered = false;

    // Guard flag: ensures the button listener is only registered once.
    let buttonListenerRegistered = false;

    extensionPanel.onShown.addListener(function(panelWindow) {

        // Map the variables to the  HTML components for display
        messageTextArea    = panelWindow.document.getElementById('messageTextArea');
        probHigherCard     = panelWindow.document.getElementById('probHigherCard');
        probLowerCard      = panelWindow.document.getElementById('probLowerCard');
        probDrawSameCard   = panelWindow.document.getElementById('probDrawSameCard');
        focusCardDisplay   = panelWindow.document.getElementById('focusCard');
        cardsRemainingDisplay = panelWindow.document.getElementById('cardsRemaining');
        for (let v = 1; v <= 13; v++) {
            deckValCells[v] = panelWindow.document.getElementById('deckVal_' + v);
        }

        // Map 5-card phase elements
        panelDoc           = panelWindow.document;
        dealtCardsSection  = panelWindow.document.getElementById('dealtCardsSection');
        dealtCardsDisplay  = panelWindow.document.getElementById('dealtCardsDisplay');
        recommendBtn       = panelWindow.document.getElementById('recommendBtn');
        recommendOutput    = panelWindow.document.getElementById('recommendOutput');
        drawResultSection  = panelWindow.document.getElementById('drawResultSection');
        drawResultDisplay  = panelWindow.document.getElementById('drawResultDisplay');

        if (!buttonListenerRegistered) {
            recommendBtn.addEventListener('click', function() {
                if (!currentDealtCards) return;
                recommendBtn.disabled = true;
                recommendOutput.textContent = 'Computing\u2026';
                // Defer so the "Computing…" text renders before the heavy computation.
                setTimeout(function() {
                    const { recommendations, totalEvaluations, elapsedMs } = getTopRecommendations(currentDealtCards);
                    renderRecommendations(recommendations, totalEvaluations, elapsedMs);
                }, 0);
            });
            buttonListenerRegistered = true;
        }

        // Register the network listener only once. onShown fires every time the
        // panel is focused, so without this guard each visit would stack a new
        // listener and process every request multiple times.
        if(!networkListenerRegistered){
            chrome.devtools.network.onRequestFinished.addListener(function(request){
                processRequest(request);
            });
            networkListenerRegistered = true;
        }

    });

    /**
     * Appends a message to the activity log.
     * @param {string} message
     */
    function appendLog(message){
        messageTextArea.value += (messageTextArea.value ? "\n" : "") + message;
    }

    /**
     * Main function used to analyze the results and calculate the probabilities
     * @param {Object} request The request returned after network communication
     */
    function processRequest(request){

        // This method is needed to get the real response of the request
        request.getContent((body) => {

            console.log("Processing request response data: ");

            // If the object exists and contains a request
            if(request && request.request){

                // Verify what type of message was received: Start, Bet Result or Retire and mapped to their response URL.

                if(request.request.url.includes(URL_DOUBLEUP_START)){
                    // Please note that every time we decide to continue playing this URL is invoqued.
                    console.log("Playing Double up!!");
                    try {
                        const responseBodyJson = JSON.parse(body);
                        const card_first = responseBodyJson.card_first;
                        // If it is the first turn then we need to initialize deck and remove the first card.
                        if(firstTurn){
                            initializeDeck();
                            updateDeck([card_first]);
                        }
                    } catch(e) {
                        console.error("Failed to parse poker_double_start response: ", e);
                    }
                }else if(request.request.url.includes(URL_DOUBLEUP_RESULT)){
                    // Response given after we execute a bet
                    console.log("Double up Result!!");
                    try {
                        const responseBodyJson = JSON.parse(body);
                        const card_first = responseBodyJson.card_first;
                        const card_second = responseBodyJson.card_second;
                        const result = responseBodyJson.result;

                        // We can either win/lose/draw
                        if(result && result == 'lose'){
                            // Reset the game.
                            resetTurn(result);
                        }else{
                            // Update the deck and remove the cards (as they will not appear again)
                            updateDeck([card_first, card_second]);
                        }
                    } catch(e) {
                        console.error("Failed to parse poker_double_result response: ", e);
                    }
                }else if(request.request.url.includes(URL_DOUBLEUP_RETIRE)){
                    // Reset turn, we retired
                    resetTurn("retire");
                }else if(request.request.url.includes(URL_POKER_DRAW)){
                    // Draw result: show final hand and win/loss to the player
                    try {
                        const responseBodyJson = JSON.parse(body);
                        handlePokerDraw(responseBodyJson);
                    } catch(e) {
                        console.error("Failed to parse poker_draw response: ", e);
                    }
                }else if(request.request.url.includes(URL_POKER_DEAL)){
                    // New deal: save dealt cards, show the 5-card phase UI
                    try {
                        const responseBodyJson = JSON.parse(body);
                        handlePokerDeal(responseBodyJson);
                    } catch(e) {
                        console.error("Failed to parse poker_deal response: ", e);
                    }
                    // Also reset the Double Up tracker for the new round
                    resetTurn("win");
                }

            }


        });
    }


    /**
     * Handles a poker_deal response: stores dealt cards and updates the 5-card phase UI.
     * @param {Object} json Parsed poker_deal response body
     */
    function handlePokerDeal(json) {
        const cardList = json.card_list;
        if (!cardList) return;

        currentDealtCards = ['1','2','3','4','5'].map(k => cardList[k]);

        // Render the 5 dealt cards
        dealtCardsDisplay.textContent = '';
        for (const code of currentDealtCards) {
            const span = panelDoc.createElement('span');
            span.textContent = cardToDisplay(code);
            dealtCardsDisplay.appendChild(span);
        }

        // Reset the UI for a fresh deal
        recommendOutput.textContent = '';
        recommendBtn.disabled = false;
        drawResultSection.style.display = 'none';
        drawResultDisplay.textContent = '';
        drawResultDisplay.className = '';

        appendLog('New deal: ' + currentDealtCards.map(cardToDisplay).join(' '));
    }

    /**
     * Handles a poker_draw response: displays the final hand result.
     * @param {Object} json Parsed poker_draw response body
     */
    function handlePokerDraw(json) {
        const result   = json.result;   // "win" or "lose"
        const handName = json.hand;     // e.g. "1000-Chip Straight"
        const medalPay = parseInt(json.pay_medal, 10);
        const medals   = json.medal ? json.medal.number : '?';

        const finalCards = json.card_list
            ? ['1','2','3','4','5'].map(k => json.card_list[k])
            : [];
        const cardStr = finalCards.map(cardToDisplay).join(' ');

        const isWin = result === 'win';
        drawResultDisplay.textContent =
            (isWin ? '\u2705 WIN' : '\u274C LOSE') +
            ' \u2014 ' + handName +
            (isWin ? ' (+' + medalPay + ' medals)' : '') +
            ' | Total: ' + medals +
            ' | Hand: ' + cardStr;
        drawResultDisplay.className = isWin ? 'win' : 'lose';

        drawResultSection.style.display = 'block';
        // Draw is done — reset the dealt area back to placeholder state
        currentDealtCards = null;
        dealtCardsDisplay.innerHTML = '<em style="color:#999">Waiting for deal\u2026</em>';
        recommendOutput.textContent = '';
        recommendBtn.disabled = true;

        appendLog('Draw result: ' + result + ' \u2014 ' + handName);
    }

    /**
     * Renders the top-N hold recommendations into the recommendOutput element.
     * @param {Array} recs Output of getTopRecommendations()
     */
    function renderRecommendations(recs, totalEvaluations, elapsedMs) {
        recommendOutput.textContent = '';

        // Stats header
        const stats = panelDoc.createElement('div');
        stats.style.cssText = 'font-size:0.85em;color:#666;margin-bottom:6px';
        stats.textContent = totalEvaluations.toLocaleString() + ' evaluations in ' + elapsedMs.toFixed(0) + ' ms';
        recommendOutput.appendChild(stats);

        recs.forEach(function(rec, idx) {
            const div = panelDoc.createElement('div');
            const holdStr = rec.heldCards.length === 0
                ? 'nothing'
                : rec.heldCards.map(cardToDisplay).join(' ');
            const evStr = rec.ev.toFixed(3);
            const handStr = rec.currentHand ? '  (' + rec.currentHand.handName + ')' : '';
            div.textContent = (idx + 1) + '.  Hold: ' + holdStr + '  |  EV: ' + evStr + handStr;
            recommendOutput.appendChild(div);
        });
    }

    /**
     *  Init full deck when user starts, remove first turn flag.
     */
    function initializeDeck(){
        console.log("First turn. Initializing deck.")
        messageTextArea.value = "First turn. Initializing deck.";
        // Initializes the deck by copying the Full Deck
        currentDeck = JSON.parse(JSON.stringify(fullDeck));
        firstTurn = false;
        focusCardDisplay.value = "";
        cardsRemainingDisplay.value = "";
        updateDeckTracker();
    }

    /**
     * Resets the variables, as the turn finished.
     * @param {string} result The fact of resseting turn, normally lose or retire.
     */
    function resetTurn(result){
        console.log("Status: "+result+". Resetting turn.")
        appendLog("Status: "+result+". Resetting turn.");
        probHigherCard.value = "";
        probLowerCard.value = "";
        probDrawSameCard.value = "";
        focusCardDisplay.value = "";
        cardsRemainingDisplay.value = "";
        for (let v = 1; v <= 13; v++) {
            deckValCells[v].textContent = "";
        }
        firstTurn = true;
    }

    /**
     * Update deck and remove cards that have appeared.
     * @param {number|array} cardsToRemove Element or Array of the cards that will be removed from the current deck
     */
    function updateDeck(cardsToRemove){
        console.log("Update deck. Cards to remove: "+cardsToRemove);
        appendLog("Update deck. Cards to remove: "+translateCardName(cardsToRemove));

        let cardFocus;

        // Remove the cards from the current deck
        for(const card of cardsToRemove){
            const cardSplitArray = card.split("_");
            const cardNumber = cardSplitArray[1];
            const cardsAvailable = currentDeck[""+cardNumber+""];
            const index = cardsAvailable.indexOf(card);
            if (index > -1) {
                cardsAvailable.splice(index, 1);
            }
            cardFocus = card;
        }

        calculateProbability(cardFocus);
    };

    /**
     * Calculate the new probability with the focus card and updates the information HTML components.
     * @param {string} cardFocus This card represents the focus to calculate the new probability, normally is the second card we receive.
     */
    function calculateProbability(cardFocus){

        console.log("Calculate probability and updating fields");
        appendLog("Updating probabilities with card focus: "+translateCardName(cardFocus));

        const totalCount = getTotalRemainingCards();
        const higherCount = getRemainingNumberOfCards(totalCount, cardFocus, true);
        const lowerCount = getRemainingNumberOfCards(totalCount, cardFocus, false);

        const probHigh = round((higherCount/totalCount)*100,2);
        const probLow = round(((lowerCount/totalCount)*100),2);
        const probDraw = round(100 - (probHigh + probLow),2);

        probHigherCard.value = probHigh;
        probLowerCard.value = probLow;
        probDrawSameCard.value = probDraw;
        focusCardDisplay.value = translateCardName(cardFocus);
        cardsRemainingDisplay.value = totalCount;
        updateDeckTracker();
    }

    /**
     * Rounds the numerical value. Found in StackOverflown
     * @param {number} value
     * @param {number} decimals
     */
    function round(value, decimals) {
        return Number(Math.round(value+'e'+decimals)+'e-'+decimals);
      }

    /**
     * Updates the per-value deck tracker cells to reflect current remaining card counts.
     */
    function updateDeckTracker(){
        for (let v = 1; v <= 13; v++) {
            deckValCells[v].textContent = currentDeck[""+v+""].length;
        }
    }

    /**
     * Get the total remaining cards in the current deck
     */
    function getTotalRemainingCards(){

        let count = 0;

        for (const key in currentDeck) {
            count += currentDeck[key].length;
        }

        return count;
    }

    /**
     * Gets the remaining number of cards higher or lower than the card focus
     * @param {number} totalCount Total cards still in the deck
     * @param {string} cardFocus The focus card to verify higher/lower values
     * @param {boolean} higher true: count higher values, low: count lower values
     */
    function getRemainingNumberOfCards(totalCount, cardFocus, higher){
        let count = 0;

        const cardSplitArray = cardFocus.split("_");
        const cardNumber = parseInt(cardSplitArray[1]);

        // No card is either higher than 1
        if(cardNumber == 1 && higher){
            return 0;
        }

        // All cards are lower than 1, except the 1s themselves
        if(cardNumber == 1 && !higher){
            const numberOnes = currentDeck["1"].length;
            return totalCount - numberOnes;
        }

        // Iterate over the deck and compare the numbers to count higher/lower values
        for (const key in currentDeck) {
            const keyNumber = parseInt(key);
            // We do not count the same values
            if(keyNumber == cardNumber){
                continue;
            }else{
                // Please note 1s were counted before, so we do not count them again.
                if(higher){
                    if(keyNumber == 1 || keyNumber > cardNumber){
                        count += currentDeck[key].length;
                    }
                }else{
                    if(keyNumber != 1 && keyNumber < cardNumber){
                        count += currentDeck[key].length;
                    }
                }
            }
        }
        return count;
    }

    /**
     * The game stores the decks as combination of suit_number, where suits are from 1:4, this function resolves that aliases to show a more understanding way.
     * @param {string|array} cards
     */
    function translateCardName(cards){

        let translation = "";

        if(cards instanceof Array){
            translation = [];
            for(let i = 0; i < cards.length; i++){
                const cardArray = cards[i].split("_");
                const cardSuit = suitsNumbers[""+cardArray[0]+""];
                const tmpTranslation = valueNames[cardArray[1]] + " of " + cardSuit;
                translation.push(tmpTranslation);

            }
        }else if(typeof(cards) === "string"){
            const cardArray = cards.split("_");
            const cardSuit = suitsNumbers[""+cardArray[0]+""];
            translation = valueNames[cardArray[1]] + " of " + cardSuit;
        }

        return translation;
    }

});

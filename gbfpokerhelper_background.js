
/**
 * Adds listener to only enable the extension in GBF page.
 */
chrome.runtime.onInstalled.addListener(() => {
    // Only enable the extension on GBF page.
    chrome.declarativeContent.onPageChanged.removeRules(undefined, () => {
        chrome.declarativeContent.onPageChanged.addRules([{
            conditions: [
                new chrome.declarativeContent.PageStateMatcher({
                    pageUrl: { hostEquals: 'game.granbluefantasy.jp' }
                })
            ],
            actions: [new chrome.declarativeContent.ShowAction()]
        }]);
    });
});
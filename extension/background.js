// Click the icon (or Alt+Shift+Q) to toggle the overlay on the current tab.
// activeTab grants access to this one tab only, and only at the moment of the click.
chrome.action.onClicked.addListener(async tab => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['overlay.js'] });
  } catch (e) {
    // chrome://, the Web Store and PDF viewers can't be scripted by any extension
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#ff5b4f' });
    chrome.action.setBadgeText({ tabId: tab.id, text: '×' });
    chrome.action.setTitle({ tabId: tab.id, title: "QA Overlay can't run on this page" });
  }
});

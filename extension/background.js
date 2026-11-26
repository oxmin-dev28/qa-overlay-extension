// Click the icon (or Alt+Shift+Q) to toggle the overlay on the current tab.
// activeTab grants access to this one tab only, and only at the moment of the click.
chrome.action.onClicked.addListener(async tab => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['vendor/axe.min.js', 'overlay.js'] });
  } catch (e) {
    // chrome://, the Web Store and PDF viewers can't be scripted by any extension
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#ff5b4f' });
    chrome.action.setBadgeText({ tabId: tab.id, text: '×' });
    chrome.action.setTitle({ tabId: tab.id, title: "QA Overlay can't run on this page" });
  }
});

// Tools from the panel: real browser zoom and Chrome's default font size.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tabId = sender.tab && sender.tab.id;
  if (!tabId) return;
  (async () => {
    if (msg.type === 'zoom') {
      await chrome.tabs.setZoomSettings(tabId, { scope: 'per-tab' }); // this tab only, resets on navigation — never remembered for the site
      await chrome.tabs.setZoom(tabId, msg.on ? 4 : 0); // 0 = back to the default zoom
      reply({ factor: await chrome.tabs.getZoom(tabId) });
    } else if (msg.type === 'font') {
      if (msg.on) {
        await chrome.fontSettings.setDefaultFontSize({ pixelSize: 20 }); // Chrome's "Large"
        await chrome.storage.session.set({ fontTab: tabId });
      } else await clearFont();
      reply({ ok: true });
    }
  })().catch(e => reply({ error: e.message }));
  return true; // async reply
});

// The font override is browser-wide, so never leave it behind: clear it when that tab navigates or closes.
async function clearFont() {
  await chrome.fontSettings.clearDefaultFontSize({}); // back to the user's own setting
  await chrome.storage.session.remove('fontTab');
}
async function clearFontFor(tabId) {
  const { fontTab } = await chrome.storage.session.get('fontTab');
  if (fontTab === tabId) await clearFont();
}
chrome.tabs.onRemoved.addListener(clearFontFor);
chrome.tabs.onUpdated.addListener((tabId, info) => { if (info.status === 'loading') clearFontFor(tabId); });

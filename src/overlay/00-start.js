// PageReady — one-click accessibility and quality audit for any page.
// Chrome extension content script: click the icon (or Alt+Shift+A) to scan, again (or Esc in the panel) to remove.
(() => {
  const ID = '__qa-overlay';
  const MAKER_URL = 'https://vladlypystii.com/services/webflow-development?utm_source=pageready&utm_medium=extension'; // free showcase: the maker's Webflow services page
  // headless: injected by the site audit (report page) — scan and hand back a summary, no UI
  const HEADLESS = self.__QA_MODE === 'headless';
  const prev = document.getElementById(ID);
  if (prev && !HEADLESS) { prev.__qa ? prev.__qa.destroy() : prev.remove(); return; } // no __qa = started from another JS world (bookmarklet vs extension)

  // In the extension, axe-core is injected next to this file and chrome.runtime exists (zoom / font tools).
  const AXE = typeof axe !== 'undefined' && typeof axe.run === 'function';
  const EXT = typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id);
  let motionTest = false; // true while Tests → Reduced motion is on: scan() then lists animations that keep running
  const host = document.createElement('div'); // created first: the checks use it to skip the overlay's own nodes
  host.id = ID;
  // smooth-scroll libraries (Lenis, Locomotive) hijack wheel/touch on window: keep the panel's own scroll to itself
  host.setAttribute('data-lenis-prevent', '');
  ['wheel', 'touchmove'].forEach(t => host.addEventListener(t, e => e.stopPropagation(), { passive: true }));


// Placeholder until the Chrome Web Store listing exists: replace with the item URL.
export const STORE_URL = 'https://chromewebstore.google.com/detail/pageready/REPLACE_WITH_ITEM_ID';

export const REPO_URL = 'https://github.com/oxmin-dev28/qa-overlay-extension';
export const INSTALL_URL = `${REPO_URL}#install`;
export const ISSUES_URL = `${REPO_URL}/issues`;
export const MAKER_URL = 'https://vladlypystii.com/services/webflow-development?utm_source=pageready&utm_medium=landing';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** Site-internal link that survives a base path: url('webflow/') → /qa-overlay-extension/webflow/ */
export const url = (path = '') => base + path.replace(/^\//, '');

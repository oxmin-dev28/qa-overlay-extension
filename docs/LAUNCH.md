# Launch checklist

Free version first. Paid plans come later, once payments are set up: the removed Pro code (licence server, history, report branding, AI agent tasks, whole site beyond 10 pages) is in git history before the "Free version" commit.

1. **Chrome Web Store developer account**: one-time fee, dedicated email.
2. **Privacy policy page**: QA Overlay sends nothing anywhere, has no server and no account.
3. **Store listing**: screenshots and promo tile are in `store/` (`node docs/store.mjs` retakes them). Upload `dist/qa-overlay-extension.zip` after `node build.mjs`.

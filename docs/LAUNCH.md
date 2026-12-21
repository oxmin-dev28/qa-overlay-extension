# Launch checklist

PageReady ships free, as a showcase: no paid plan. The old Pro code (licence server, history, report branding, AI agent tasks, whole site beyond 10 pages) stays in git history before the "Free version" commit.

1. **Chrome Web Store developer account**: one-time fee, dedicated email.
2. **Privacy policy page**: text in `docs/privacy.md`. PageReady sends nothing anywhere, has no server and no account.
3. **Store listing**: texts and the privacy-practices answers are in `docs/store-listing.md`; screenshots and promo tile in `store/` (`node docs/store.mjs` retakes them). Upload `dist/pageready.zip` after `node build.mjs`.

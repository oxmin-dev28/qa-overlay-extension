# Launch checklist

What's left before QA Overlay can be sold. Code is done on this branch; these steps need your accounts.

1. **Chrome Web Store developer account**: one-time fee, dedicated email.
2. **Privacy policy page** on your site (text in the positioning doc). Mention the Pro licence check: the key goes to the licence server on activation and once a week.
3. **Paddle seller account**: products for Pro $7/month, $49/year, and the $79 lifetime launch offer.
4. **Licence server**: deploy `server/` (see server/README.md), set `LICENCE_API` in `extension/background.js`.
5. **Buy page**: `https://vladlypystii.com/qa-overlay` is linked from the Pro view (`BUY_URL` in `src/overlay/27-pro.js`). Create it, or change the link.
6. **Repository**: the code is MIT and public. Before selling Pro, decide whether new versions stay public (anyone can remove the Pro check from a fork) or move to a private repository.
7. **Store listing**: screenshots and promo tile are in `store/` (`node docs/store.mjs` retakes them). Upload `dist/qa-overlay-extension.zip` after `node build.mjs`.

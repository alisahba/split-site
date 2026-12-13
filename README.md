The website for Split: the home page (with a playable cut and the support section), the daily run in the browser, and the privacy page.

Published at https://alisahba.github.io/split-site/

These two addresses are registered with Apple and must not change:
- https://alisahba.github.io/split-site/ (Support URL)
- https://alisahba.github.io/split-site/privacy.html (Privacy Policy URL)

- `engine.js`: the game itself (measuring, drawing, sound, buttons), shared by `cut.js` (home page) and `daily/daily.js`.
- `daily/days` and `daily/shapes`: the daily runs to the end of 2030, written by `Tools/webdaily` in the game's own repository. Never edit them by hand. If the app's daily run changes, write them again.
- When a script or stylesheet changes, raise the `?v=` number wherever it is linked, so browsers fetch the new one.

`class="live"` on the body tag in index.html shows the App Store buttons. Take it off to show "Coming soon".

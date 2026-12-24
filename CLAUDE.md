# SloppFilter

Skips AI-made YouTube Shorts and Instagram Reels. Two apps, same rules: a browser extension (JavaScript, MV3) and later an Android app (Kotlin, AccessibilityService). iOS is out of scope.

**Promise:** if YouTube or Instagram labels a video as AI, or the user blocked the channel, it gets skipped. If unsure, it plays.

The first version (`../Projects_/sloppfilter`) failed because every phase was scaffolded before phase 1 worked, and it failed silently. Do not copy code from it.

## Rules

- Work on one step at a time. Do not scaffold later steps. Move on only when the pass test succeeds on the real site or app.
- Never fail silently. A lookup that breaks is `unknown`, gets reported, and the video plays. Never treat it as "not AI".
- Tie every verdict to the video ID, never to a page element. These sites reuse elements.
- Plain JavaScript, no build step. The extension ships no dependencies; Playwright is for the live test only.
- No API keys in the extension or app. Watch history stays on the device.

## Git

- One branch per step (`step-2-instagram-check`), merged to `main` by pull request once its pass test succeeds. `main` always works.
- Small commits, one change each, pushed regularly. Run `npm test` before each commit, and `npm run test:live` before merging anything that touches `extension/`.
- Every bug found on a real site gets a fixture or live scenario with its fix.
- Commits and pull requests carry no Claude attribution lines.

## YouTube: what we measured (2026-12-24)

- `POST /youtubei/v1/reel/reel_item_watch` returns the label by video ID, median 190 ms. It agreed with `/next` on 72 of 72 Shorts. That shows the sources agree, not that the label is always right.
- The AI label is a `howThisWasMadeSectionViewModel` linking to `answer/15447836`. Auto-dubbed videos use the same section with `answer/15569972`. The link is the same in English, Hindi and Tamil; the text is not.
- `reel_watch_sequence` (the upcoming list) is not a reliable label source: it missed a Short that `reel_item_watch` labelled. Use it only to get upcoming IDs.
- Never search the page HTML for the label. It also holds data for the next Short, so the wrong video gets flagged.
- A nonexistent video still returns status SUCCEEDED, with no panels.
- Bursts of lookups get a temporary 403. That is `unknown`, so the Short plays. Keep look-ahead small.
- The YouTube Data API is not used for detection.

## Instagram: what we measured (2026-12-24, signed out, public Reels)

- Each video object in the page's embedded JSON has `code` and `ai_label_info`. `null` means no label. A non-empty `attribution_label_text` (such as "AI content") is the label shown on screen. It agreed with the screen on 75 of 75 Reels (32 labelled, 43 not).
- The text is translated (Hindi and Tamil checked). Test for non-empty, never for the words.
- `attribution_label_text: ""` showed no label on screen (1 Reel). It may mean AI-edited; unproven, so it plays.
- Parse the JSON and match on the object's own `code`. Text matching failed on 19 of 75, mostly where the label sat far from the code.
- A `fetch()` of the Reel page from inside instagram.com returns a page without the field, so there is no lookup by ID as on YouTube. The extension must read data the page already loads.
- Not checked: the signed-in Reels feed. `/reels/` and hashtags need a login. Run `scripts/instagram-check.js` there.
- Known virtual accounts often carry no label (`lilmiquela`, most of `imma.gram`), so the block list matters more here.

## Steps

1. **Skip labelled Shorts (extension).** Pass: 50 of 50 labelled Shorts skipped, including fast scrolling, going back, and direct links; no unlabelled Short skipped.
2. **Instagram check (web).** Compare 30 labelled and 30 unlabelled Reels. Pass: one source reads at least 58 of 60 correctly. If none does, Instagram skips by blocked account only.
3. **Skip labelled Reels (extension).** Pass: same as step 1, on instagram.com.
4. **Extension v1, both sites.** Block-channel/account button, always-allow, "Skipped: AI label" message with undo, popup with counts and label-reader health per site. Pass: a week of daily use with no wrong skips caused by our code.
5. **Android check.** `uiautomator dump` of a labelled Short in the YouTube app and a labelled Reel in the Instagram app, on a real phone. Decide per app. Label and @handle visible: build it. Handle only: channel list comes first. Neither: Firefox for Android instead.
6. **Android v1.** Same rules, checked by the same test cases. Pass: 50 of 50 per app on a real phone.
7. **Release.** Chrome Web Store, Firefox (including Android), APK. Pass: five people install it without help.
8. **Checked channel/account list** for unlabelled slop. List one only if at least 3 of 15 sampled videos are clearly AI and none show a real creator. Keep evidence, accept appeals, stay within official API quotas. Pass: at most 1% of human videos skipped on a 1,000-video set.
9. **Optional:** a frame model that blurs and asks, and never skips on its own.

**Current step: 2.** Step 1 passed on 2026-12-24 (live test, and the user's own Chrome). Step 2 meets its 58 of 60 bar signed out; still to do: run the check in the user's signed-in Reels feed.

## Commands

- Unit tests: `npm test`
- Live test on real YouTube: `npm run test:live` (once before: `npm install && npx playwright install chromium`)
- Load: `chrome://extensions`, Developer mode, Load unpacked, choose `extension/`. Verdicts appear in the YouTube tab's console, prefixed `[SloppFilter]`.

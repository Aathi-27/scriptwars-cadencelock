# CadenceLock (Lite) — keystroke rhythm authenticator

**Live demo:** _deployed URL_
**Built for:** Script Wars 2026 (GeekHaven × OpenCode) — 24-hour solo vanilla web challenge.
**Tier:** Easy · 100 points

![Enrolled profile, cadence bars and a verdict](screenshot-1.png)

## What it does

A login that checks how you type, not only what you type. You enroll a passphrase three times;
each attempt records the inter-key flight times with `performance.now()`, and the three sets are
averaged into a rhythm profile saved in `localStorage`. To unlock, you type the same passphrase
again and every gap is scored against that profile. A tolerance slider sets how strict the match
must be, and a live cadence bar shows expected against actual timing for each character.

## Acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Enroll a custom passphrase across 3 repetitions | Done — auto-advances to Unlock when the third attempt matches |
| 2 | Inter-key latencies from `performance.now()`, `event.repeat` ignored | Done |
| 3 | Paste blocked in enrollment and verification | Done — `paste` and `drop` are prevented |
| 4 | Backspace/clear keeps the timestamp array aligned | Done — `times.pop()` with the character |
| 5 | Configurable tolerance slider | Done — 40–300 ms, live |
| 6 | Expected vs actual cadence bars | Done — one column per gap, coloured by tolerance |
| 7 | Accessible unlocked/denied feedback with a numeric percentage | Done — verdict pill, percentage, live region |
| 8 | Responsive, keyboard accessible | Done — the field is the only control you need |
| 9 | Optional: normalized rhythm mode | Done — compares shape, not absolute speed |
| 10 | Optional: attempt history (last 5) | Done |
| 11 | Zero console errors | Done — verified in headless Chrome |

## The two README questions

**Q1 — Five letters, two Backspaces, then Shift for a capital: how do the timestamps stay in sync?**

In the `keydown` handler on `#typed`: `event.repeat` returns immediately, so a held key never adds a
timestamp; `event.key.length !== 1` returns too, which is why Shift (and Control, Alt, arrows) never
push a timestamp — only the capital letter does; Backspace does `typed = typed.slice(0, -1)` and
`times.pop()` together, so the two arrays always have the same length. Five letters give five
timestamps, two Backspaces leave three, and Shift+letter adds exactly one more.

**Q2 — Saved gap 200 ms, I type it in 300 ms: what score, and what does the slider change?**

`scoreAgainstProfile()` gives that gap `max(0, 1 - |actual - expected| / tolerance)`. At the default
tolerance of 120 ms that is `1 - 100/120 = 0.167`, so 16.7% for that gap; the attempt's score is the
mean of every gap's ratio. Dragging the slider only changes `tolerance`: at 300 ms the same gap
scores 66.7%, at 40 ms it clamps to 0. Unlocking needs a mean of at least 70%.

## How to run

```bash
python3 -m http.server 5173     # then open http://localhost:5173
```

## How it is built

The deployed build is three files: `index.html`, `styles.css` (design tokens, components and mission
styles) and `app.js` (the mission logic and its helpers, in one ES module). No frameworks, no
libraries, no build step, no network requests at runtime.


## Known limitations

The profile is stored unencrypted in `localStorage`, which is fine for a demo but not a real
credential store; someone holding the profile could imitate the rhythm.

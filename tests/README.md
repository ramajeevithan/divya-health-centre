# Divya Health Centre — parity test suite (plain HTML → Astro)

Verifies **every feature** of the current static site so the Astro rebuild can
be diffed against a captured baseline. 21 named tests, one per feature.

## Setup (one time)

```bash
cd /home/hatch/workspace/divya-health-centre/tests
npm install
npx playwright install chromium
```

## Capture the baseline (current plain-HTML site)

```bash
# 1. Serve the current site (from the site dir, NOT the tests dir):
cd /home/hatch/workspace/divya-health-centre/site
python3 -m http.server 8901 &

# 2. Run the suite and save the baseline:
cd /home/hatch/workspace/divya-health-centre/tests
BASE_URL=http://localhost:8901 npx playwright test
node save-baseline.js            # reads results.json + .details.jsonl -> baseline.json
```

`baseline.json` holds, per test name: `status` (passed/failed/skipped) and a
short `detail` string.

## Test the Astro rebuild and diff

```bash
# Serve the rebuilt site on another port, e.g. 8902, then:
cd /home/hatch/workspace/divya-health-centre/tests
BASE_URL=http://localhost:8902 npx playwright test
node save-baseline.js results.json .details.jsonl newrun.json
node diff.js baseline.json newrun.json
```

`diff.js` prints **newly failing** (regressions — exit 1), **newly passing**,
**still failing** (parity, unchanged), and added/removed tests.

## What the 21 tests cover

Pages & structure: HTTP 200 + effective `document.title` (the source has ~20
stacked `<title>` tags — the browser uses the first); all 9 section ids;
about block text; nav anchors resolve + relative links return 200; footer
address/phone/Google Maps iframe; `/Doctor/` login form structure.

Interactive: Bootstrap hero carousel advances; Swiper testimonials advance;
GLightbox opens from gallery; FAQ accordion toggles all 7 questions; stat
counters animate to targets; mobile nav toggle; back-to-top; WhatsApp
floating button href + ripple span.

React apps (Babel-compiled in browser, 30s waits): symptom checker (6
buttons, empty/IBS/generic result paths); virtual tour (all 5 organ
descriptions); education center (all 3 topic panels).

Feedback form: hidden until Google sign-in; rating-required alert; submit
attempt with rating set. Console/page errors on `/` and `/Doctor/`.

Assets: every `<img>` and every local CSS/JS reference returns HTTP 200.

## What could NOT be tested (and why)

- **React apps in a sandbox without CDN access** — the apps need React 17 +
  Babel standalone from cdnjs. This sandbox blocks cdnjs/fonts.googleapis.com/
  accounts.google.com (`ERR_EMPTY_RESPONSE`), so the three React tests
  *skip* here with a recorded reason. Run the suite on a machine with full
  internet access and they execute normally (the skip becomes "newly passing"
  in the diff).
- **Google sign-in flow** — completing real OAuth in a test is impossible;
  the suite asserts the sign-in button element exists and stands in for a
  successful login by unhiding the form via JS.
- **Doctor login backend** — the form posts to a dead backend (`config.html`);
  only structure/required fields are asserted, no login is attempted.
- **External links** (`wa.me`, Google Maps) — hrefs are asserted; targets are
  never followed. The Maps iframe is checked for presence + `src`, not for
  rendered map tiles (consent walls make that non-deterministic).
- **Visual/animation fidelity** (AOS reveals, preloader, carousel easing) —
  behavior is asserted (elements appear, slides advance), not pixel output.
- **First-party font 404s** — `fontawesome-free`, `bootstrap-icons` and
  `boxicons` vendor dirs ship without their `.woff2` files, so the browser
  logs 404s. This is a real (cosmetic) site defect, so the console-error test
  fails on it by design; if the rebuild fixes the fonts it shows as
  "newly passing".

## Source quirks the rebuild must preserve

- `document.title` is `Divya Health Care Center` (first of ~20 stacked titles).
- Hero slider is Bootstrap carousel (`data-bs-interval="5000"`), not Swiper.
- Testimonials Swiper shows all 3 slides at once on desktop (`slidesPerView: 3`,
  `allowSlideNext: false`) — it only advances at narrow widths; the suite
  tests advancing at 500px viewport.
- Virtual-tour organ buttons render as `Stomach, SmallIntestine,
  LargeIntestine, Liver, Pancreas` (no spaces — `charAt(0).toUpperCase() +
  slice(1)`).
- Counter targets: Expert Doctors 2, Departments 2, Research Labs 2, Awards 10.
- **Duplicate `id="faq6"`** — two collapse divs share the id (GERD answer and
  peptic-ulcer answer); Bootstrap toggles both at once. Parity means keeping
  this behavior, not "fixing" it silently.
- **Back-to-top is covered by the WhatsApp widget** — `#whatsapp-widget`
  (`position:fixed; z-index:9999; bottom-right`) overlaps `.back-to-top`
  (`z-index:996`), so real pointer clicks can never reach the button. The
  suite asserts the `.active` class behavior and the anchor's scroll-to-top
  default via a trusted JS click.

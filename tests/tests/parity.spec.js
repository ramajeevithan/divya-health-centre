/**
 * Parity suite: Divya Health Centre clinic website (plain HTML -> Astro).
 *
 * Verifies EVERY feature of the current site so the Astro rebuild can be
 * diffed against this baseline. Run against the current site to produce
 * baseline.json, then re-run against the rebuilt site and diff.
 *
 * Notes on the source under test (index.html):
 * - Hero "slider" is a Bootstrap carousel (#heroCarousel), not Swiper.
 * - Testimonials and gallery sliders are Swiper instances.
 * - The file has ~20 stacked <title> tags; document.title resolves to the FIRST.
 * - SymptomChecker / VirtualTour / EducationCenter are React 17 apps compiled
 *   in-browser by Babel standalone -> generous waits. They are styled with
 *   Tailwind CSS 2.2.19 loaded from cdnjs (line 110 of index.html).
 */
const { test, expect } = require('@playwright/test');
const { record } = require('../support/details');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8901';

test.beforeEach(async ({ page }) => {
  const resp = await page.goto('/');
  expect(resp.status()).toBe(200);
  await page.waitForLoadState('load');
});

// ---------------------------------------------------------------------------
// Pages & structure
// ---------------------------------------------------------------------------

test('home returns 200 and resolves the effective document.title', async ({ page }) => {
  // The source has ~20 stacked <title> tags; per HTML spec document.title
  // is the FIRST one. The rebuild must produce the same effective title.
  const title = await page.title();
  record(test.info(), `document.title resolved to "${title}"`);
  expect(title).toBe('Divya Health Care Center');
});

test('all main sections are present', async ({ page }) => {
  const ids = [
    'hero', 'services', 'departments', 'testimonials', 'gallery',
    'faq', 'education-center', 'virtual-tour', 'symptom-checker',
  ];
  for (const id of ids) {
    await expect(page.locator(`#${id}`), `section #${id}`).toHaveCount(1);
  }
  record(test.info(), `all ${ids.length} sections present by id`);
});

test('about block shows clinic welcome and doctor name', async ({ page }) => {
  const welcome = page.getByText('Welcome to Our Gastro Clinic');
  await welcome.scrollIntoViewIfNeeded();
  await expect(welcome).toBeVisible();
  const doctor = page.getByText('Dr. Vijayabhaskar Venkatesan');
  await doctor.scrollIntoViewIfNeeded();
  await expect(doctor).toBeVisible();
  record(test.info(), 'about block text verified');
});

test('header nav anchors resolve and relative links return 200', async ({ page }) => {
  const hrefs = await page
    .locator('a[href]')
    .evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('href')))]);
  const problems = [];
  for (const href of hrefs) {
    if (!href || href === '#') continue; // no-op anchors
    if (/^(https?:)?\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:')) {
      continue; // external links: never followed, hrefs asserted elsewhere
    }
    if (href.startsWith('#')) {
      const id = href.slice(1);
      // getElementById via evaluate: Node has no CSS.escape; also handles
      // the site's duplicate ids (e.g. two id="faq6" divs) gracefully.
      const found = await page.evaluate((i) => !!document.getElementById(i), id);
      if (!found) problems.push(`anchor ${href} has no target`);
    } else {
      const url = new URL(href, BASE_URL).href;
      const res = await page.request.get(url);
      if (res.status() !== 200) problems.push(`link ${href} -> HTTP ${res.status()}`);
    }
  }
  record(test.info(), `checked ${hrefs.length} unique hrefs`);
  expect(problems).toEqual([]);
});

test('footer shows address, phone and a Google Maps iframe', async ({ page }) => {
  const footer = page.locator('#footer');
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByText('No. 17A, Ulagalandar, East Maada St')).toBeVisible();
  await expect(footer.getByText('Kanchipuram, Tamil Nadu 631502')).toBeVisible();
  await expect(footer.getByText('+91 9176576586')).toBeVisible();
  const iframe = footer.locator('iframe[src*="google.com/maps"]');
  await expect(iframe).toHaveCount(1);
  const src = await iframe.getAttribute('src');
  record(test.info(), `footer contact verified; maps iframe src="${src}"`);
});

test('doctor login page loads with username/password form', async ({ page }) => {
  const resp = await page.goto('/Doctor/');
  expect(resp.status()).toBe(200);
  await page.waitForLoadState('load');
  const form = page.locator('#loginForm');
  await expect(form).toBeVisible();
  const username = page.locator('#username');
  await expect(username).toHaveAttribute('type', 'text');
  await expect(username).toHaveAttribute('required', '');
  const password = page.locator('#password');
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveAttribute('required', '');
  // The form posts to a dead backend (config.html); structure only, no login attempt.
  record(test.info(), '#loginForm with required #username (text) and #password (password)');
});

// ---------------------------------------------------------------------------
// Interactive features
// ---------------------------------------------------------------------------

test('hero carousel (Bootstrap) has 3 slides and advances', async ({ page }) => {
  const items = page.locator('#heroCarousel .carousel-item');
  await expect(items).toHaveCount(3);
  const activeIndex = await page.evaluate(() =>
    [...document.querySelectorAll('#heroCarousel .carousel-item')].findIndex((el) =>
      el.classList.contains('active')
    )
  );
  expect(activeIndex).toBeGreaterThanOrEqual(0);
  await page.locator('#heroCarousel .carousel-control-next').click();
  await page.waitForFunction(
    (prev) =>
      [...document.querySelectorAll('#heroCarousel .carousel-item')].findIndex((el) =>
        el.classList.contains('active')
      ) !== prev,
    activeIndex,
    { timeout: 8000 }
  );
  record(test.info(), '3 slides; active slide changed after next-button click');
});

test('testimonials Swiper slider advances', async ({ page }) => {
  // At desktop width Swiper shows all 3 slides at once (slidesPerView: 3)
  // and sets allowSlideNext: false, so advancing is only possible at narrow
  // widths (breakpoint 320 -> slidesPerView: 1). Test the real behavior there.
  await page.setViewportSize({ width: 500, height: 800 });
  await page.reload();
  await page.waitForLoadState('load');
  const slider = page.locator('.testimonials-slider');
  await expect(
    slider.locator('.swiper-slide:not(.swiper-slide-duplicate)')
  ).toHaveCount(3);
  // Stop autoplay so the advance we measure is the one we trigger.
  const before = await page.evaluate(() => {
    const sw = document.querySelector('.testimonials-slider').swiper;
    sw.autoplay.stop();
    return sw.realIndex;
  });
  await page.evaluate(() =>
    document.querySelector('.testimonials-slider').swiper.slideNext()
  );
  await page.waitForFunction(
    (b) => document.querySelector('.testimonials-slider').swiper.realIndex !== b,
    before,
    { timeout: 8000 }
  );
  record(test.info(), '3 original slides; realIndex advanced on slideNext()');
});

test('gallery lightbox opens on item click', async ({ page }) => {
  // Stop the gallery autoplay so the active slide can't change mid-click,
  // then click the link in the currently ACTIVE (visible) slide.
  await page.evaluate(() => {
    document.querySelector('.gallery-slider').swiper.autoplay.stop();
  });
  const activeLink = page.locator(
    '.gallery-slider .swiper-slide-active .gallery-lightbox'
  );
  await expect(activeLink).toHaveCount(1);
  await activeLink.click();
  const overlay = page.locator('.glightbox-container');
  await expect(overlay).toBeVisible({ timeout: 8000 });
  record(test.info(), 'GLightbox overlay opened from gallery item');
  await page.keyboard.press('Escape');
  await expect(overlay).toBeHidden({ timeout: 5000 });
});

test('FAQ accordion expands and collapses each answer', async ({ page }) => {
  const questions = page.locator('#faq .question');
  const n = await questions.count();
  expect(n).toBe(7); // faq1..faq5 plus two triggers sharing #faq6
  const shownCount = (target) => page.locator(`${target}.show`).count();
  for (let i = 0; i < n; i++) {
    const q = questions.nth(i);
    const target = await q.getAttribute('href'); // e.g. "#faq1"
    await q.scrollIntoViewIfNeeded();
    if ((await shownCount(target)) > 0) {
      await q.click(); // normalize: start collapsed
      await expect.poll(() => shownCount(target), { timeout: 5000 }).toBe(0);
    }
    await q.click();
    // NOTE: the source has TWO divs with id="faq6" (GERD answer and peptic
    // ulcer answer); Bootstrap's querySelectorAll toggles both, so assert >= 1.
    await expect.poll(() => shownCount(target), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
    await q.click();
    await expect.poll(() => shownCount(target), { timeout: 5000 }).toBe(0);
  }
  record(test.info(), 'all 7 FAQ questions toggle their collapse targets (two share #faq6)');
});

test('stat counters animate from 0 to their targets', async ({ page }) => {
  const nums = page.locator('.dashboard2024_number');
  await expect(nums).toHaveCount(4);
  const targets = await nums.evaluateAll((els) =>
    els.map((e) => e.getAttribute('data-dashboard-count'))
  );
  await page.locator('.dashboard2024_container').scrollIntoViewIfNeeded();
  for (let i = 0; i < targets.length; i++) {
    await page.waitForFunction(
      ([idx, target]) =>
        document.querySelectorAll('.dashboard2024_number')[idx].textContent.trim() === target,
      [i, targets[i]],
      { timeout: 15000 }
    );
  }
  record(test.info(), `counters reached targets [${targets.join(', ')}]`);
});

test('mobile nav toggle shows and hides the mobile menu', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const toggle = page.locator('.mobile-nav-toggle');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.locator('#navbar.navbar-mobile')).toHaveCount(1);
  await expect(toggle).toHaveClass(/bi-x/);
  await toggle.click();
  await expect(page.locator('#navbar.navbar-mobile')).toHaveCount(0);
  await expect(toggle).toHaveClass(/bi-list/);
  record(test.info(), 'hamburger toggles #navbar.navbar-mobile and the icon class');
});

test('back-to-top button appears on scroll and returns to top', async ({ page }) => {
  const btn = page.locator('.back-to-top');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForFunction(() => window.scrollY > 100, null, { timeout: 8000 });
  await expect(btn).toHaveClass(/active/, { timeout: 5000 });
  // NOTE: #whatsapp-widget (position:fixed, z-index:9999, bottom-right)
  // physically overlaps .back-to-top, so a real pointer click can never reach
  // the button. element.click() is trusted and performs the anchor default
  // (href="#"), which is exactly the site's scroll-to-top mechanism.
  await page.evaluate(() => document.querySelector('.back-to-top').click());
  await page.waitForFunction(() => window.scrollY < 50, null, { timeout: 8000 });
  record(
    test.info(),
    '.back-to-top activates after scroll and returns to top on click; ' +
      'note: #whatsapp-widget overlaps it, intercepting real pointer clicks'
  );
});

test('WhatsApp floating button links to wa.me and ripples on click', async ({ page }) => {
  const link = page.locator('.whatsapp-link');
  const href = await link.getAttribute('href');
  expect(href).toContain('wa.me/9176576586');
  // Synthetic click: runs the ripple handler without navigating away.
  const rippleCount = await page.evaluate(() => {
    document
      .querySelector('.whatsapp-link')
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return document.querySelectorAll('.whatsapp-link > span').length;
  });
  expect(rippleCount).toBe(1);
  record(test.info(), `href="${href}"; click appends ripple span`);
});

// ---------------------------------------------------------------------------
// React apps (compiled in-browser by Babel standalone)
//
// The apps need React 17 + Babel standalone from cdnjs. If those hosts are
// unreachable from the test machine, the apps cannot render; the tests skip
// with a recorded reason instead of failing on an environmental issue.
// ---------------------------------------------------------------------------

async function requireReactCDN(page, testInfo) {
  // Astro build: the apps are server-rendered islands with bundled JS, no CDN
  // needed. If the app containers already rendered buttons, proceed.
  const islandsRendered = await page.evaluate(() =>
    ['symptom-checker-app', 'virtual-tour-app', 'education-center-app'].every(
      (id) => document.getElementById(id)?.querySelectorAll('button').length > 0
    )
  );
  if (islandsRendered) return;
  const ok = await page.evaluate(
    () => typeof React !== 'undefined' && typeof ReactDOM !== 'undefined' && typeof Babel !== 'undefined'
  );
  if (!ok) {
    record(testInfo, 'SKIPPED: cdnjs (react/react-dom/babel) unreachable from test sandbox');
    test.skip(true, 'React/Babel CDN unreachable from test sandbox');
  }
}

test('symptom checker: 6 symptoms, selection, and result messages', async ({ page }) => {
  await requireReactCDN(page, test.info());
  const app = page.locator('#symptom-checker-app');
  await expect(app.locator('button')).toHaveCount(7, { timeout: 30000 }); // 6 symptoms + Check Symptoms

  const checkBtn = app.getByRole('button', { name: 'Check Symptoms', exact: true });
  const painBtn = app.getByRole('button', { name: 'Abdominal pain', exact: true });
  const bloatBtn = app.getByRole('button', { name: 'Bloating', exact: true });

  // No selection -> prompt message.
  await checkBtn.click();
  await expect(app.getByText('Please select at least one symptom.')).toBeVisible();

  // Select Abdominal pain -> selected style (bg-purple-600) toggles on.
  await painBtn.click();
  await expect(painBtn).toHaveClass(/bg-purple-600/);
  await bloatBtn.click();
  await checkBtn.click();
  await expect(
    app.getByText(
      'These symptoms might indicate irritable bowel syndrome. Please consult our gastroenterologist.'
    )
  ).toBeVisible();

  // Deselect pain -> generic appointment message.
  await painBtn.click();
  await expect(painBtn).not.toHaveClass(/bg-purple-600/);
  await checkBtn.click();
  await expect(
    app.getByText(
      'Based on your symptoms, we recommend scheduling an appointment with our specialist for a proper diagnosis.'
    )
  ).toBeVisible();

  record(test.info(), '6 symptom buttons; empty/IBS/generic result paths verified');
});

test('virtual tour: all 5 organs update name and description', async ({ page }) => {
  await requireReactCDN(page, test.info());
  const app = page.locator('#virtual-tour-app');
  await expect(app.locator('button')).toHaveCount(5, { timeout: 30000 });
  const expected = {
    Stomach: 'The stomach is a muscular organ that breaks down food using stomach acid.',
    SmallIntestine: 'The small intestine absorbs most of the nutrients from the food we eat.',
    LargeIntestine: 'The large intestine absorbs water and forms stool.',
    Liver: 'The liver produces bile and helps in detoxification.',
    Pancreas: 'The pancreas produces enzymes that help in digestion.',
  };
  for (const [organ, desc] of Object.entries(expected)) {
    await app.getByRole('button', { name: organ, exact: true }).click();
    await expect(app.locator('h3')).toHaveText(organ);
    await expect(app.getByText(desc)).toBeVisible();
  }
  record(test.info(), 'all 5 organ descriptions verified');
});

test('education center: 3 topics each show their content panel', async ({ page }) => {
  await requireReactCDN(page, test.info());
  const app = page.locator('#education-center-app');
  const topics = {
    'Understanding GERD':
      'Gastroesophageal reflux disease (GERD) occurs when stomach acid frequently flows back into the esophagus...',
    'Importance of Colonoscopy':
      'A colonoscopy is a crucial screening tool for colorectal cancer, allowing early detection and prevention...',
    'Managing IBS':
      'Irritable Bowel Syndrome (IBS) is a common disorder affecting the large intestine. Symptoms can often be managed through diet and lifestyle changes...',
  };
  const buttons = app.locator('button');
  await expect(buttons).toHaveCount(3, { timeout: 30000 });
  for (const [title, content] of Object.entries(topics)) {
    await app.getByRole('button', { name: title, exact: true }).click();
    const panel = app.locator('div.bg-white');
    await expect(panel.locator('h3')).toHaveText(title);
    await expect(panel.getByText(content)).toBeVisible();
  }
  record(test.info(), 'all 3 topic panels verified');
});

// ---------------------------------------------------------------------------
// Feedback form (Google sign-in cannot be completed in test)
// ---------------------------------------------------------------------------

test('feedback form validates rating and attempts submit', async ({ page }) => {
  const form = page.locator('#feedback-form');
  await expect(form).toBeHidden(); // shown only after Google sign-in
  await expect(page.locator('#g_id_onload')).toHaveCount(1); // sign-in button present

  // Stand in for a successful sign-in: unhide the form.
  await page.evaluate(() => {
    document.getElementById('feedback-form').style.display = 'block';
  });
  await expect(form).toBeVisible();
  // Let the site's own submit handler run: drop native `required` validation.
  await page.evaluate(() => {
    document.querySelectorAll('#feedback-form [required]').forEach((el) => el.removeAttribute('required'));
  });

  let dialogMsg = null;
  page.on('dialog', async (d) => {
    dialogMsg = d.message();
    await d.dismiss();
  });

  // No rating -> the site's alert.
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(500);
  expect(dialogMsg).toBe('Please select a rating before submitting.');

  // With rating -> no alert; the form attempts to submit.
  dialogMsg = null;
  // The star radio inputs are visually hidden (display:none via .stars CSS),
  // so click via JS instead of Playwright's actionability-checked check().
  await page.evaluate(() => document.getElementById('star3').click());
  await form.locator('textarea[name="comment"]').fill('Great service!');
  await page.evaluate(() => {
    window.__submitted = false;
    document
      .getElementById('feedback-form')
      .addEventListener('submit', (e) => {
        window.__submitted = true;
        e.preventDefault(); // keep the test page; the submit event still fired
      });
  });
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => window.__submitted === true, null, { timeout: 5000 });
  expect(dialogMsg).toBeNull();
  record(test.info(), 'rating-required alert verified; submit attempted with rating set');
});

// ---------------------------------------------------------------------------
// Console / page errors
// ---------------------------------------------------------------------------

test('no console errors or page errors on / and /Doctor/', async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  const failedLocal = []; // failed requests to the site itself (real defects)
  const failedExternal = []; // failed third-party requests (environmental)
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
  });
  page.on('pageerror', (err) => pageErrors.push(String(err && err.message).slice(0, 200)));
  page.on('requestfailed', (r) => {
    (r.url().startsWith(BASE_URL) ? failedLocal : failedExternal).push(
      `${r.url().slice(0, 120)} :: ${r.failure()?.errorText}`
    );
  });
  page.on('response', (r) => {
    if (r.status() >= 400) {
      (r.url().startsWith(BASE_URL) ? failedLocal : failedExternal).push(
        `${r.url().slice(0, 120)} :: HTTP ${r.status()}`
      );
    }
  });

  // Listeners must be attached before load to catch early errors.
  await page.reload();
  await page.waitForLoadState('load');
  await page.waitForTimeout(5000);
  await page.goto('/Doctor/');
  await page.waitForLoadState('load');
  await page.waitForTimeout(3000);

  // Exclusions (environmental, not site code):
  // - "anime is not defined": anime.js comes from cdnjs, which the sandbox
  //   blocks (ERR_EMPTY_RESPONSE). Loads fine with real internet.
  // - Failed EXTERNAL requests (cdnjs, fonts.googleapis.com, accounts.google.com,
  //   lh3.googleusercontent.com, google maps): the sandbox blocks these hosts.
  //   Third-party tracking/identity noise by definition.
  const realPageErrors = pageErrors.filter((m) => !/\banime is not defined\b/.test(m));
  const realConsole = consoleErrors.filter(
    (m) => !/^Failed to load resource/.test(m) // resource failures are classified via request events below
  );
  const problems = [
    ...realPageErrors.map((m) => `pageerror: ${m}`),
    ...realConsole.map((m) => `console: ${m}`),
    ...[...new Set(failedLocal)].map((m) => `local request failed: ${m}`),
  ];
  const extHosts = [...new Set(failedExternal.map((m) => m.split('/')[2]))];
  record(
    test.info(),
    problems.length === 0
      ? `no real errors; excluded as environmental: external hosts unreachable in sandbox [${extHosts.join(', ')}], "anime is not defined" (blocked cdnjs)`
      : `REAL ERRORS: ${problems.join(' | ')} || excluded environmental external failures: [${extHosts.join(', ')}]`
  );
  expect(problems).toEqual([]);
});

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

test('every image on the page returns HTTP 200', async ({ page }) => {
  const srcs = await page
    .locator('img')
    .evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('src')).filter(Boolean))]);
  const problems = [];
  for (const src of srcs) {
    if (src.startsWith('data:')) continue;
    const url = new URL(src, BASE_URL).href;
    if (!url.startsWith(BASE_URL)) continue; // external: not followed
    const res = await page.request.get(url);
    if (res.status() !== 200) problems.push(`${src} -> HTTP ${res.status()}`);
  }
  record(test.info(), `checked ${srcs.length} unique img srcs`);
  expect(problems).toEqual([]);
});

test('all local CSS and JS references return HTTP 200', async ({ page }) => {
  const css = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('href')).filter(Boolean));
  const js = await page
    .locator('script[src]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('src')).filter(Boolean));
  const problems = [];
  for (const ref of [...new Set([...css, ...js])]) {
    if (/^(https?:)?\/\//i.test(ref) || ref.startsWith('data:')) continue; // CDN: not fetched
    const url = new URL(ref, BASE_URL).href;
    const res = await page.request.get(url);
    if (res.status() !== 200) problems.push(`${ref} -> HTTP ${res.status()}`);
  }
  record(test.info(), `checked ${css.length} stylesheets + ${js.length} scripts`);
  expect(problems).toEqual([]);
});

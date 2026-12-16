// Layout guard (standalone QA, needs headless Chrome + playwright). Run at repository root:
//   python3 Arcade2/gameplay-integration/build.py /tmp/v58.html
//   node Arcade2/gameplay-integration/qa-layout.cjs /tmp/v58.html
// Rule: NO screen or dialog may require scrolling to reach an action. For every screen x viewport it fails when
//  (a) an element in the open dialog / home menu has scrollHeight > clientHeight + 1 with overflow auto|scroll,
//  (b) a visible button is not fully inside the viewport (or content is clipped by its dialog),
//  (c) two visible buttons overlap.
// Every page of a paged dialog and both views of the result screen are checked. One line per screen x viewport;
// exit code 1 on any failure. JPEG screenshots (844x390) go to /tmp/v58-shots/ (not committed).
const fs = require('fs');
const path = require('path');
function playwright() {
  for (const name of [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/npm-tools/node_modules/playwright', 'playwright-core'].filter(Boolean)) {
    try { return require(name); } catch {}
  }
  throw Error('Install playwright or set PLAYWRIGHT_MODULE');
}
const FILE = path.resolve(process.argv[2] || '/tmp/v58.html');
const SHOTS = process.env.SHOTS || '/tmp/v58-shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const VIEWPORTS = [
  { w: 844, h: 390, banner: false },
  { w: 780, h: 360, banner: false },
  { w: 844, h: 330, banner: true },
  { w: 780, h: 300, banner: true }
];
// Screens where body.banner-on applies (ads-native57.BANNER_SCREENS).
const BANNER_SCREENS = new Set(['home', 'locker', 'records', 'career', 'settings']);
const DIALOGS = [
  ['home', 'home'], ['intro', 'intro'], ['howto', 'howto'], ['settings', 'settings'], ['career', 'career'], ['locker', 'locker'],
  ['records', 'records'], ['report', 'report'], ['bracket', 'bracket'], ['saveError', 'saveError'], ['pause', 'pause'],
  ['pauseSettings', 'settingsPause'], ['pauseHowto', 'howtoPause']
];
const RESULTS = [
  ['quick-win', { mode: 'quick', you: 11, cpu: 7 }],
  ['quick-loss', { mode: 'quick', you: 5, cpu: 11 }],
  ['quick-win-12', { mode: 'quick', you: 12, cpu: 10 }],
  ['sudden-death-win', { mode: 'quick', you: 8, cpu: 8, sudden: true, winner: 'you' }],
  ['sudden-death-loss', { mode: 'quick', you: 8, cpu: 8, sudden: true, winner: 'cpu' }],
  ['final-buzzer-win', { mode: 'quick', you: 8, cpu: 6, timeout: true }],
  ['career-loss', { mode: 'career', you: 6, cpu: 11 }],
  ['career-win-first-key', { mode: 'career', you: 11, cpu: 9 }],
  ['career-win-key-2', { mode: 'career', you: 11, cpu: 4 }],
  ['cup-round-win', { mode: 'cup', you: 11, cpu: 8 }],
  ['bracket-active-run', 'bracket'],
  ['cup-round-loss', { mode: 'cup', you: 7, cpu: 11 }],
  ['crown-won', { mode: 'crown' }],
  ['defense', { mode: 'defense', you: 11, cpu: 5 }],
  ['defense-loss', { mode: 'defense', you: 4, cpu: 11 }]
];

// Runs inside the page. root = open dialog panel, or the home layer when no dialog is open.
const CHECK = String.raw`(() => {
  const vw = innerWidth, vh = innerHeight, bad = [];
  const overlay = document.getElementById('overlay');
  const dialog = overlay && !overlay.hidden;
  const tutorial = !dialog && !document.getElementById('tut').hidden;
  // V5.9: no home button may show behind a dialog, and the old #pace mode line must not exist in the HUD.
  if (dialog) { const home = document.getElementById('home'); if (home && getComputedStyle(home).visibility !== 'hidden') bad.push('home layer visible behind dialog'); }
  if (document.getElementById('pace')) bad.push('#pace still in the DOM');
  const root = dialog ? document.getElementById('panel') : tutorial ? document.getElementById('hud') : document.getElementById('home');
  const visible = el => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.hidden) return false;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const name = el => (el.id ? '#' + el.id : el.className ? '.' + String(el.className).trim().split(/\s+/)[0] : el.tagName.toLowerCase()) + ' "' + (el.textContent || '').trim().slice(0, 24) + '"';
  const all = [root, ...root.querySelectorAll('*')];
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (!visible(el)) continue;
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1)
      bad.push('(a) scrolls ' + name(el) + ' ' + el.scrollHeight + '>' + el.clientHeight);
  }
  const buttons = [...root.querySelectorAll('button')].filter(visible);
  const rects = buttons.map(b => b.getBoundingClientRect());
  buttons.forEach((b, i) => {
    const r = rects[i];
    if (r.left < -.5 || r.top < -.5 || r.right > vw + .5 || r.bottom > vh + .5)
      bad.push('(b) off-screen ' + name(b) + ' [' + [r.left, r.top, r.right, r.bottom].map(Math.round) + '] vp ' + vw + 'x' + vh);
  });
  for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) {
    const a = rects[i], c = rects[j];
    // The round HUD action buttons are circles: compare by centre distance, not by bounding box.
    if (buttons[i].classList.contains('act') && buttons[j].classList.contains('act')) {
      const d = Math.hypot((a.left + a.right - c.left - c.right) / 2, (a.top + a.bottom - c.top - c.bottom) / 2);
      if (d < (a.width + c.width) / 2 - 1) bad.push('(c) overlap ' + name(buttons[i]) + ' x ' + name(buttons[j]));
      continue;
    }
    const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
    if (w > 1 && h > 1) bad.push('(c) overlap ' + name(buttons[i]) + ' x ' + name(buttons[j]));
  }
  if (tutorial) {
    // V5.9 tutorial overlay: banner, Skip and finger hint must be on screen, must not touch each other or the pause button, and Skip is a 44 px target.
    const box = id => { const e = document.getElementById(id); return e && visible(e) ? e.getBoundingClientRect() : null; };
    const tb = box('tut'), sk = box('tutSkip'), pz = box('pause'), fg = box('tutFinger');
    const hit = (a, b) => a && b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    if (!tb) bad.push('(d) tutorial banner not visible');
    else if (tb.left < 0 || tb.top < 0 || tb.right > vw || tb.bottom > vh) bad.push('(b) tutorial banner off-screen');
    if (hit(tb, sk)) bad.push('(c) overlap tutorial banner x Skip');
    if (hit(tb, pz)) bad.push('(c) overlap tutorial banner x Pause');
    if (!sk) bad.push('(d) Skip button not visible');
    else if (sk.width < 43.5 || sk.height < 43.5) bad.push('(d) Skip below 44 px: ' + Math.round(sk.width) + 'x' + Math.round(sk.height));
    if (fg && (fg.left < 0 || fg.top < 0 || fg.right > vw || fg.bottom > vh)) bad.push('(b) finger hint off-screen');
    const hs = document.getElementById('score'); if (hs && visible(hs)) bad.push('(d) scoreboard visible during the tutorial');
  }
  if (dialog) {
    // Content clipped by the paged body or the panel counts as a failure too (nothing may be hidden by overflow:hidden).
    const body = root.querySelector('.pbody'), pr = root.getBoundingClientRect();
    if (pr.top < -.5 || pr.bottom > vh + .5 || pr.left < -.5 || pr.right > vw + .5) bad.push('(b) panel outside viewport');
    if (body) {
      const br = body.getBoundingClientRect();
      for (const el of body.children) {
        if (!visible(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom > br.bottom + 1 || r.right > br.right + 1) bad.push('(b) clipped ' + name(el));
      }
    }
    for (const el of root.querySelectorAll('.phead,.pbar')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > pr.bottom + 1 || r.top < pr.top - 1) bad.push('(b) clipped ' + name(el));
    }
    const close = root.querySelector('#close');
    if (root.querySelector('.phead') && !close && !window.__noCloseOk) { /* some dialogs have no close by design */ }
  }
  const num = document.getElementById('pgNum');
  const pager = dialog && root.querySelector('.pager') && !root.querySelector('.pager').hidden;
  return { bad, buttons: buttons.length, page: pager && num ? num.textContent : '', next: pager ? !document.getElementById('pgNext').disabled : false, dialog };
})()`;

(async () => {
  if (!fs.existsSync(FILE)) { console.error('missing ' + FILE); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const { chromium } = playwright();
  const browser = await chromium.launch({
    executablePath: CHROME, headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const rows = [];
  const report = (id, vp, pages, bad, note = '') => {
    const ok = bad.length === 0;
    rows.push({ id, vp, ok });
    console.log((ok ? 'PASS ' : 'FAIL ') + id.padEnd(34) + vp.padEnd(8) + ' pages=' + pages + (note ? ' ' + note : '') + (ok ? '' : '\n       ' + [...new Set(bad)].slice(0, 6).join('\n       ')));
  };
  for (const vp of VIEWPORTS) {
    const tag = vp.w + 'x' + vp.h;
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: UA });
    await ctx.addInitScript(() => {
      // Stand-in for the Android bridge so rewarded offers can appear (no ads are ever shown).
      window.BlazeAdsNative = { showRewarded() {}, showInterstitial() {}, setBanner() {}, requestState() {} };
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));
    await page.goto('file://' + FILE + '#qa');
    try { await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 120000 }); }
    catch (e) { report('boot', tag, 0, ['page did not boot: ' + String(e.message).split('\n')[0].slice(0, 160) + ' ' + errors.join(' | ').slice(0, 200)]); await ctx.close(); continue; }
    await page.waitForTimeout(500);
    const ads = on => page.evaluate(o => window.__blazeAdEvent({ type: 'ready', rewarded: o, interstitial: false, privacyOptions: true }), on);
    const banner = on => page.evaluate(o => document.body.classList.toggle('banner-on', o), on);
    const shot = vp.w === 844 && vp.h === 390;
    // Checks every page of the open screen; returns {pages, bad}.
    const sweep = async (id, extra = '') => {
      const bad = []; let pages = 0, guard = 0;
      for (;;) {
        const r = await page.evaluate(CHECK);
        pages++;
        bad.push(...r.bad.map(b => (r.page ? 'page ' + r.page + ': ' : '') + b));
        if (shot) await page.screenshot({ path: path.join(SHOTS, (id + extra).replace(/[^\w.-]+/g, '_') + (r.page ? '-p' + r.page.split('/')[0] : '') + '.jpg'), type: 'jpeg', quality: 70 });
        if (!r.next || ++guard > 20) break;
        await page.click('#pgNext');
        await page.waitForTimeout(40);
      }
      return { pages, bad };
    };
    const run = async (id, fn, withBanner) => {
      try {
        await banner(withBanner);
        const note = await fn();
        const r = await sweep(id);
        report(id, tag, r.pages, r.bad, note || '');
      } catch (e) { report(id, tag, 0, ['could not open: ' + String(e.message).split('\n')[0].slice(0, 160)]); }
      await banner(false);
    };
    for (const [id, name] of DIALOGS) {
      const inBanner = BANNER_SCREENS.has(name === 'settingsPause' ? 'dialog' : name);
      if (vp.banner && !inBanner) continue;
      await ads(true);
      await run(id, () => page.evaluate(n => window.__qa.open(n), name), vp.banner && inBanner);
    }
    // V5.9 tutorial overlay, every phase (finger hint position changes per phase).
    if (!vp.banner) for (const ph of ['swipe', 'stepback', 'shoot', 'block', 'ready']) {
      await run('tutorial.' + ph, async () => { await page.evaluate(p => window.__qa.open('tutorial', p === 'swipe' ? null : p), ph); await page.waitForTimeout(250); }, false);
      await page.evaluate(() => window.__qa.open('home'));
    }
    if (vp.banner) { await ctx.close(); if (errors.length) console.log('page errors: ' + errors.slice(0, 3).join(' | ')); continue; }
    // Rival card ("preparing") must be checked inside its 1.8 s window, then wait for the match to start.
    await ads(true);
    await run('preparing', async () => { await page.evaluate(() => { window.__qa.open('home'); return window.__qa.open('preparing'); }); });
    await page.waitForFunction(() => window.__qa.mode === 'play', null, { timeout: 15000 }).catch(() => {});
    for (const offers of [true, false]) {
      await ads(offers);
      for (const [id, spec] of RESULTS) {
        const label = 'result.' + id + (offers ? '.offers' : '.none');
        if (spec === 'bracket') { if (!offers) continue; await run('bracket-active-run', () => page.evaluate(() => window.__qa.open('bracket'))); continue; }
        const views = ['tiles', 'details'];
        for (const view of views) {
          if (view === 'tiles') {
            await run(label + '.summary', async () => {
              await page.evaluate(s => window.__qa.finish(s), spec);
              const n = await page.evaluate(() => document.querySelectorAll('.offers .adbtn').length);
              return 'offers=' + n;
            });
          } else {
            await run(label + '.details', async () => {
              if (await page.evaluate(() => !document.getElementById('rdet'))) throw Error('no Details toggle (result screen not open)');
              await page.click('#rdet');
              await page.waitForTimeout(60);
            });
          }
        }
      }
    }
    if (errors.length) console.log('page errors @' + tag + ': ' + errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  const fail = rows.filter(r => !r.ok);
  console.log('\nSUMMARY: ' + (rows.length - fail.length) + '/' + rows.length + ' screen x viewport checks passed' + (fail.length ? ', ' + fail.length + ' FAILED' : ''));
  const byVp = {};
  for (const r of rows) { byVp[r.vp] = byVp[r.vp] || { pass: 0, fail: 0 }; byVp[r.vp][r.ok ? 'pass' : 'fail']++; }
  for (const [v, c] of Object.entries(byVp)) console.log('  ' + v.padEnd(8) + 'pass ' + c.pass + '  fail ' + c.fail);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

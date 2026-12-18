// Smoke test: serves the repo locally, opens each page in headless Chrome and checks that
// the app boots and its main controls still work. Run with `npm test`.
//
// It catches the breakages this codebase is prone to: a script that throws on load, a
// script loaded out of order, a data-on-* attribute naming an action that doesn't exist, or
// an action calling a function that was renamed or removed.
//
// Needs Chrome or Chromium. Set CHROME_PATH if it isn't found automatically.
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);
const executablePath = chromeCandidates.find((p) => existsSync(p));
if (!executablePath) { console.error('Chrome not found. Set CHROME_PATH.'); process.exit(2); }

// Requests that only work on EdgeOne (cloud functions) are expected to 404 locally.
const EXPECTED_404 = ['/api/config', '/api/system-status'];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!file.startsWith(normalize(root))) { res.writeHead(403); return res.end(); }
  try { const body = readFileSync(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openPage(path) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const problems = [];
  page.on('pageerror', (e) => problems.push(`${path}: uncaught ${e.message.split('\n')[0]}`));
  page.on('console', (m) => { if (m.type() === 'error' && /Unknown action|Action ".*" failed|View hook failed/.test(m.text())) problems.push(`${path}: ${m.text()}`); });
  page.on('response', (r) => {
    const url = new URL(r.url());
    if (url.origin === base && r.status() >= 400 && !EXPECTED_404.includes(url.pathname)) problems.push(`${path}: ${r.status()} ${url.pathname}`);
  });
  await page.evaluateOnNewDocument(() => {
    for (let i = 1; i < 10; i++) localStorage.setItem('hero_intro_' + i, '1');
    localStorage.setItem('hero_tour_done', '1'); localStorage.setItem('hero_tut', '1');
    sessionStorage.setItem('mq_devUnlocked', '1');
    document.cookie = 'cairn_consent=essential; path=/';
  });
  await page.goto(base + path, { waitUntil: 'load', timeout: 60000 });
  return { page, problems };
}

// Checks that each data-on-* name on the page (plus `extraNames`) is registered in HERO_ACTIONS
// and that the functions those actions call exist.
async function auditActions(page, path, extraNames = []) {
  const audit = await page.evaluate((extra) => {
    const used = new Set(extra);
    document.querySelectorAll('*').forEach((el) => { for (const a of el.attributes) if (a.name.startsWith('data-on-')) used.add(a.value); });
    const missing = [...used].filter((name) => !(name in HERO_ACTIONS));
    const broken = [];
    for (const name of used) {
      const fn = HERO_ACTIONS[name]; if (!fn) continue;
      const body = fn.toString().replace(/^function \(event\) \{|\}$/g, '');
      for (const [, call] of body.matchAll(/(?:^|[;\s(!])((?:window\.)?[A-Za-z_$][\w$]*)\(/g)) {
        const id = call.replace(/^window\./, '');
        if (['if', 'Number', 'String'].includes(id)) continue;
        try { if (typeof (0, eval)(id) !== 'function') broken.push(`${name} → ${id}`); } catch { broken.push(`${name} → ${id}`); }
      }
    }
    return { missing, broken };
  }, extraNames);
  check(!audit.missing.length, `${path}: data-on-* names with no action: ${audit.missing.join(', ')}`);
  check(!audit.broken.length, `${path}: actions calling missing functions: ${audit.broken.join(', ')}`);
}

// ---- index.html: the app ----
{
  const { page, problems } = await openPage('/index.html');
  await sleep(4000);
  await page.evaluate(() => {
    try { closeChangelogPopup(false); } catch {}
    document.querySelectorAll('#site-cover,#launch-gate,#dev-screen,#cookie-banner').forEach((e) => e.style.setProperty('display', 'none', 'important'));
    document.documentElement.classList.remove('launch-locked');
  });

  // Every data-on-* attribute in the page and in the JS sources must name a registered action,
  // and those actions must call functions that exist once the app has booted.
  const sourceNames = new Set();
  const { readdirSync } = await import('node:fs');
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    if (p.endsWith('.js')) for (const [, n] of readFileSync(p, 'utf8').matchAll(/data-on-(?:click|change|input|keydown|submit)="([^"$]+)"/g)) sourceNames.add(n);
  });
  walk(join(root, 'js'));
  await auditActions(page, '/index.html', [...sourceNames]);

  // Every button and link needs a name screen readers can announce.
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role="button"]')].filter((el) => {
    if (el.closest('[aria-hidden="true"]')) return false;
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim()
      || (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join('').trim()
      || [...el.querySelectorAll('img[alt]')].map((img) => img.alt).join('').trim();
    return !name;
  }).map((el) => el.id ? '#' + el.id : el.outerHTML.slice(0, 120)));
  check(!unnamed.length, `index.html: buttons/links without an accessible name:\n    ${unnamed.join('\n    ')}`);

  // Navigating with real clicks: the view changes and the nav highlight follows.
  for (const view of ['leaderboard-view', 'settings-view', 'profile-view']) {
    const selector = `#nav-actions button[data-on-click="switchView:${view}"]`;
    const exists = await page.$(selector);
    if (!exists) { check(false, `index.html: nav button for ${view} not found`); continue; }
    await page.click(selector);
    await sleep(500);
    const state = await page.evaluate((v, sel) => ({
      visible: !document.getElementById(v).classList.contains('hidden'),
      active: document.querySelector(sel).classList.contains('nav-active'),
      bodyView: document.body.dataset.view,
    }), view, selector);
    check(state.visible, `index.html: clicking nav did not show ${view}`);
    check(state.active, `index.html: nav highlight did not move to ${view}`);
    check(state.bodyView === view, `index.html: view hooks did not run for ${view}`);
  }

  // A change handler: the motion preference toggle flips data-motion.
  const motionBefore = await page.evaluate(() => document.documentElement.dataset.motion || 'on');
  const motionToggle = await page.$('[data-on-click="setPref:motion:toggle"]');
  if (motionToggle) {
    await page.evaluate(() => switchView('settings-view'));
    await sleep(400);
    await page.evaluate(() => document.querySelector('[data-on-click="setPref:motion:toggle"]').click());
    const motionAfter = await page.evaluate(() => document.documentElement.dataset.motion || 'on');
    check(motionAfter !== motionBefore, 'index.html: motion toggle did nothing');
    await page.evaluate(() => document.querySelector('[data-on-click="setPref:motion:toggle"]').click());
  }

  // The in-app prompt dialog returns typed values and cleans up after itself.
  const prompt = await page.evaluate(async () => {
    const pending = customPrompt({ title: 'Test', fields: [{ name: 'url', label: 'URL' }] });
    await new Promise((r) => setTimeout(r, 100));
    document.querySelector('#cm-fields input').value = 'https://example.com';
    document.getElementById('cm-ok').click();
    const value = await pending;
    return { value, open: document.getElementById('confirm-modal').classList.contains('open'), fields: document.querySelectorAll('#cm-fields input').length };
  });
  check(prompt.value && prompt.value.url === 'https://example.com', 'index.html: customPrompt did not return the typed value');
  check(!prompt.open && prompt.fields === 0, 'index.html: customPrompt did not close cleanly');

  // Starting a quiz from the home card reaches the quiz view (needs locations; skip offline).
  await page.evaluate(() => switchView('home-view'));
  await sleep(400);
  const hasLocations = await page.evaluate(() => Array.isArray(globalLocations) && globalLocations.length > 0);
  if (hasLocations) {
    await page.click('.home-card-main');
    await sleep(800);
    check(await page.evaluate(() => !document.getElementById('quiz-view').classList.contains('hidden')), 'index.html: home card did not start the quiz');
    await page.evaluate(() => switchView('home-view'));
  }

  failures.push(...problems);
  await page.close();
}

// ---- fallback.html and system.html: they must load without script errors ----
for (const path of ['/fallback.html', '/system.html']) {
  const { page, problems } = await openPage(path);
  await sleep(2500);
  if (await page.evaluate(() => typeof HERO_ACTIONS !== 'undefined')) await auditActions(page, path);
  failures.push(...problems);
  await page.close();
}

await browser.close();
server.close();
if (failures.length) {
  console.error(`Smoke test failed (${failures.length}):\n- ` + failures.join('\n- '));
  process.exit(1);
}
console.log('Smoke test passed.');

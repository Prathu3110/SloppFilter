// Runs the real extension on live YouTube, signed out. Takes about two minutes.
// Setup once: npm install && npx playwright install chromium
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EXTENSION = path.join(import.meta.dirname, '../extension');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (condition, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await condition()) return true;
  return false;
};
const idOf = (page) => page.url().match(/shorts\/([\w-]{11})/)?.[1];

async function shortsFor(tag, count) {
  const res = await fetch(`https://www.youtube.com/hashtag/${tag}/shorts`, {
    headers: { cookie: 'SOCS=CAI', 'user-agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36' },
  });
  return [...new Set([...(await res.text()).matchAll(/\/shorts\/([\w-]{11})/g)].map((m) => m[1]))].slice(0, count);
}

// Expected answer from a different endpoint than the one the extension uses.
async function expectedAi(videoId) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20261222.00.00' } }, videoId }),
  });
  if (!res.ok) throw new Error(`/next answered ${res.status}`);
  return (await res.text()).includes('answer/15447836');
}

async function withBrowser(run) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sloppfilter-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    viewport: { width: 1300, height: 850 },
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
  try {
    await context.addCookies([{ name: 'SOCS', value: 'CAI', domain: '.youtube.com', path: '/' }]);
    const page = await context.newPage();
    const logs = [];
    page.on('console', (m) => m.text().startsWith('[SloppFilter]') && logs.push(m.text().slice(14)));
    await run({ context, page, logs });
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

const results = [];
const record = (scenario, id, pass, logs) => results.push({ scenario, id, pass, logs: [...logs] });
const each = (scenario, ids, run) =>
  withBrowser(async (browser) => {
    for (const id of ids) {
      browser.logs.length = 0;
      try {
        record(scenario, id, await run(browser, id), browser.logs);
      } catch (error) {
        record(scenario, id, false, [...browser.logs, error.message.split('\n')[0]]);
      }
    }
  });
const open = (page, id) => page.goto(`https://www.youtube.com/shorts/${id}`, { waitUntil: 'domcontentloaded' });

const directLink = (truth) => async ({ page, logs }, id) => {
  await open(page, id);
  await until(() => logs.some((l) => l.startsWith(`${id} label:`)), 8000);
  if (truth.get(id)) await until(() => idOf(page) !== id, 7000);
  await sleep(700);
  return truth.get(id) ? idOf(page) !== id : idOf(page) === id && logs.includes(`${id} label: none`);
};

const goBack = async ({ page, logs }, id) => {
  await open(page, id);
  if (!(await until(() => logs.includes(`${id} skipped`), 9000))) return false;
  for (let i = 0; i < 4 && idOf(page) !== id; i++) {
    await sleep(900);
    await page.click('#navigation-button-up button');
    await until(() => idOf(page) === id, 1000);
  }
  await sleep(1500);
  return idOf(page) === id;
};

const scrollAwayDuringLookup = async ({ context, page, logs }, id) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const slow = async (route) => {
    if (route.request().postData()?.includes(id)) await held;
    await route.continue();
  };
  await context.route('**/reel_item_watch*', slow);
  try {
    await open(page, id);
    await page.waitForSelector('#navigation-button-down button');
    await sleep(1500);
    await page.click('#navigation-button-down button');
    if (!(await until(() => idOf(page) !== id, 1500))) throw new Error('test could not scroll away');
    const second = idOf(page);
    if (logs.some((l) => l.startsWith(`${id} label:`))) throw new Error('lookup was not held back');
    release();
    if (!(await until(() => logs.includes(`${id} label: ai`), 4000))) throw new Error('verdict never arrived');
    await sleep(1500);
    return !logs.includes(`${id} skipped`) && (idOf(page) === second || logs.includes(`${second} skipped`));
  } finally {
    release();
    await context.unroute('**/reel_item_watch*', slow);
  }
};

const lists = await Promise.all([
  ...['sora', 'veo3', 'aivideo', 'aianimation'].map((tag) => shortsFor(tag, 15)),
  ...['cooking', 'woodworking'].map((tag) => shortsFor(tag, 8)),
]);
const ids = [...new Set(lists.flat())];
const truth = new Map();
const queue = [...ids];
// Two at a time with pauses: YouTube answers 403 to bursts.
await Promise.all([1, 2].map(async () => {
  for (let id; (id = queue.shift()); await sleep(250)) truth.set(id, await expectedAi(id));
}));
const labelled = ids.filter((id) => truth.get(id));

await Promise.all([
  ...[0, 1, 2, 3].map((n) => each('direct link', ids.filter((_, i) => i % 4 === n), directLink(truth))),
  each('go back', labelled.slice(0, 5), goBack),
  each('scroll away during lookup', labelled.slice(5, 10), scrollAwayDuringLookup),
]);

const failed = results.filter((r) => !r.pass);
for (const scenario of new Set(results.map((r) => r.scenario))) {
  const rows = results.filter((r) => r.scenario === scenario);
  console.log(`${scenario}: ${rows.filter((r) => r.pass).length} of ${rows.length}`);
}
console.log(`labelled ${labelled.length}, unlabelled ${ids.length - labelled.length}`);
if (failed.length) console.log('FAILED', JSON.stringify(failed, null, 1));
process.exitCode = failed.length || labelled.length < 50 ? 1 : 0;

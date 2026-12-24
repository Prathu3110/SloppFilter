const NEXT_BUTTON = '#navigation-button-down button';
const log = (...args) => console.log('[SloppFilter]', ...args);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const currentId = () => location.pathname.match(/^\/shorts\/([\w-]{11})/)?.[1] ?? null;

const skipped = new Set(); // going back to a skipped Short plays it
let lastId = null;

async function skip(id) {
  for (let attempt = 0; attempt < 5; attempt++) {
    document.querySelector(NEXT_BUTTON)?.click();
    for (let waited = 0; waited < 1000; waited += 50) {
      await sleep(50);
      if (currentId() !== id) {
        skipped.add(id);
        log(id, 'skipped');
        return;
      }
    }
  }
  log(id, 'SKIP FAILED: next button missing or not responding');
}

async function check(id) {
  if (skipped.has(id)) return log(id, 'already skipped once, playing');
  let label = 'unknown';
  try {
    label = await fetchLabel(id);
  } catch (error) {
    log(id, 'lookup failed:', error.message);
  }
  log(id, 'label:', label);
  // The user may have scrolled on while we waited.
  if (label === 'ai' && currentId() === id) await skip(id);
}

// YouTube changes the URL without loading a page, and content scripts get no event for that.
setInterval(() => {
  const id = currentId();
  if (id === lastId) return;
  lastId = id;
  if (id) check(id);
}, 150);

log('loaded');

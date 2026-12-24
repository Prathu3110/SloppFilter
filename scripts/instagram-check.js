// Paste into the console on https://www.instagram.com/reels/ while signed in, scroll about
// 15 Reels, then run slopReport(). Read-only: sends nothing, stores nothing. Reload to remove.
(() => {
  const labels = new Map(); // Reel code -> label text, '(empty)' or 'none'
  const seen = [];
  const sources = {};

  const collect = (value, source) => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.code === 'string' && 'ai_label_info' in value) {
      const info = value.ai_label_info;
      labels.set(value.code, info ? info.attribution_label_text || '(empty)' : 'none');
      sources[source] = (sources[source] ?? 0) + 1;
    }
    for (const key in value) collect(value[key], source);
  };
  const read = (text, source) => {
    if (typeof text !== 'string' || !text.includes('ai_label_info')) return;
    for (const part of [text, ...text.split('\n')]) {
      try {
        collect(JSON.parse(part.replace(/^for \(;;\);/, '')), source);
        if (part === text) return;
      } catch {} // streamed responses are one JSON object per line
    }
  };

  document.querySelectorAll('script[type="application/json"]').forEach((s) => read(s.textContent, 'page'));
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', () => {
      if (this.responseType === '' || this.responseType === 'text') read(this.responseText, 'xhr');
      else if (this.responseType === 'json') collect(this.response, 'xhr');
    });
    return send.apply(this, args);
  };
  const originalFetch = window.fetch;
  window.fetch = async (...args) => {
    const response = await originalFetch(...args);
    response.clone().text().then((text) => read(text, 'fetch'), () => {});
    return response;
  };

  let last = null;
  setInterval(() => {
    const code = location.pathname.match(/\/reels?\/([\w-]{8,})/)?.[1];
    if (!code || code === last) return;
    last = code;
    const row = { code, labelWhenItStarted: labels.get(code) ?? 'not known yet' };
    seen.push(row);
    console.log('[SloppFilter check]', row.code, row.labelWhenItStarted);
  }, 150);

  window.slopReport = () => JSON.stringify({
    reels: seen.map((row) => ({ ...row, labelNow: labels.get(row.code) ?? 'never found' })),
    sources,
    buttons: [...new Set([...document.querySelectorAll('[role="button"][aria-label], button[aria-label]')]
      .map((el) => el.getAttribute('aria-label')).filter((name) => /next|previous|navigate/i.test(name)))],
  }, null, 1);
  console.log('[SloppFilter check] ready. Scroll about 15 Reels, then run slopReport()');
})();

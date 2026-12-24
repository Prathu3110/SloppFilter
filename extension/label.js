// Help page linked from YouTube's "Made with AI" section. The link is the same in every
// language, and auto-dubbed videos link to a different page (15569972).
const AI_HELP_LINK = 'youtube/answer/15447836';

// Returns 'ai', 'none' or 'unknown'. A missing description panel means we could not read
// the video, so it is 'unknown', never 'none'.
function readLabel(response) {
  const items = response?.engagementPanels
    ?.map((p) => p.engagementPanelSectionListRenderer?.content?.structuredDescriptionContentRenderer?.items)
    .find(Array.isArray);
  if (!items) return 'unknown';
  const isAi = items.some((item) => JSON.stringify(item.howThisWasMadeSectionViewModel ?? '').includes(AI_HELP_LINK));
  return isAi ? 'ai' : 'none';
}

async function fetchLabel(videoId) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/reel/reel_item_watch?prettyPrint=false', {
    method: 'POST',
    credentials: 'omit', // keep lookups out of the user's YouTube account
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      // ponytail: fixed client version; if every verdict turns 'unknown', update this first
      context: { client: { clientName: 'WEB', clientVersion: '2.20261222.00.00' } },
      playerRequest: { videoId },
      disablePlayerResponse: true,
    }),
  });
  if (!res.ok) throw new Error(`YouTube answered ${res.status}`);
  return readLabel(await res.json());
}

// Runs in the page's MAIN world so it can read YouTube's own page data — page
// globals and component state are invisible to the isolated content script.
// YouTube no longer fills the chapters panel until it is opened, so these blobs
// are the only reliable source of chapter titles and times. We relay them out
// via window.postMessage.

const SOURCE = 'chapshuffle';

interface RelayChapter {
  title: string;
  startSeconds: number;
}

// ytInitialData is deeply nested and untyped; walk it with a narrow helper.
type Unknown = Record<string, unknown> | undefined;
const get = (obj: Unknown, key: string): Unknown => obj?.[key] as Unknown;

function videoIdOf(data: Unknown): unknown {
  return get(get(data, 'currentVideoEndpoint'), 'watchEndpoint')?.['videoId'];
}

// Candidate chapter blobs, most-current first. `ytd-watch-flexy.data` is the
// component YouTube re-renders on SPA navigation, so it tracks the video on
// screen. `window.ytInitialData` is only refreshed by a full document load and
// keeps pointing at the previously loaded video after an in-page navigation,
// which is what made the button silently stop appearing.
function chapterSources(): Unknown[] {
  const flexy = document.querySelector('ytd-watch-flexy') as (Element & { data?: Unknown }) | null;
  const initial = (window as unknown as { ytInitialData?: Unknown }).ytInitialData;
  return [flexy?.data, initial].filter((source): source is Unknown => Boolean(source));
}

function parseChapters(data: Unknown): RelayChapter[] | null {
  const markersMap = get(
    get(
      get(get(get(data, 'playerOverlays'), 'playerOverlayRenderer'), 'decoratedPlayerBarRenderer'),
      'decoratedPlayerBarRenderer'
    ),
    'playerBar'
  );
  const map = get(get(markersMap, 'multiMarkersPlayerBarRenderer'), 'markersMap');
  if (!Array.isArray(map)) return null;

  const entry = map.find((m) =>
    Array.isArray((m as { value?: { chapters?: unknown } })?.value?.chapters)
  );
  const chapters = (entry as { value?: { chapters?: unknown[] } } | undefined)?.value?.chapters;
  if (!Array.isArray(chapters) || chapters.length === 0) return null;

  const parsed: RelayChapter[] = [];
  for (const raw of chapters) {
    const renderer = get(raw as Unknown, 'chapterRenderer');
    const title = String(get(renderer, 'title')?.['simpleText'] ?? '').trim();
    const startMs = Number(renderer?.['timeRangeStartMillis'] ?? NaN);
    if (!title || Number.isNaN(startMs)) continue;
    parsed.push({ title, startSeconds: Math.max(0, Math.round(startMs / 1000)) });
  }
  return parsed.length > 0 ? parsed : null;
}

function readChapters(): RelayChapter[] | null {
  // Without a video id in the address bar there is nothing to validate a blob
  // against, so relay nothing rather than trusting whichever video it describes.
  const currentVideoId = new URLSearchParams(window.location.search).get('v');
  if (currentVideoId === null) return null;

  for (const data of chapterSources()) {
    // Only parse a source that provably describes the video on screen. A source
    // for a different video is skipped, not treated as "no chapters", so a stale
    // blob can never mask a current one later in the list.
    if (videoIdOf(data) !== currentVideoId) continue;
    const parsed = parseChapters(data);
    if (parsed) return parsed;
  }
  return null;
}

function postChapters(): void {
  window.postMessage(
    { source: SOURCE, type: 'chapters', chapters: readChapters() },
    window.location.origin
  );
}

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as { source?: string; type?: string } | null;
  if (data?.source === SOURCE && data.type === 'request') {
    postChapters();
  }
});

// Refresh proactively on SPA navigation. The relay itself re-reads the sources
// each time, so this picks up the new video as soon as its component data lands.
document.addEventListener('yt-navigate-finish', postChapters);
postChapters();

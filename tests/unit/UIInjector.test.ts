import { UIInjector } from '../../src/ui/UIInjector';
import { analyticsReporter } from '../../src/analytics/AnalyticsReporter';
import type { Chapter } from '../../src/types';
import {
  ACTIVE_PLAYBACK_HEARTBEAT_MS,
  ACTIVITY_REFRESH_INTERVAL_MS,
} from '../../src/analytics/PlaybackActivityMonitor';

// Chapters now arrive from the MAIN-world page script via ChapterBridge. Mock
// the bridge so tests can publish chapters synchronously instead of simulating
// the cross-world postMessage round-trip.
let mockPageChapters: Chapter[] | null = null;
jest.mock('../../src/youtube/ChapterBridge', () => ({
  ChapterBridge: class {
    start(): void {}
    stop(): void {}
    request(): void {}
    current(): Chapter[] | null {
      return mockPageChapters;
    }
  },
}));

jest.mock('../../src/analytics/AnalyticsReporter', () => ({
  analyticsReporter: {
    notifyEligiblePlayback: jest.fn().mockResolvedValue(undefined),
    notifyActivePlayback: jest.fn().mockResolvedValue(undefined),
    notifyProductEvent: jest.fn().mockResolvedValue(undefined),
    markSessionInactive: jest.fn().mockResolvedValue(undefined),
    touchSession: jest.fn(),
  },
}));

function buildChromeMock(initialStore: Record<string, unknown> = {}) {
  const store = { ...initialStore };
  const changeListeners = new Set<
    (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => void
  >();
  const storageArea = {
    get: (keys: string[], cb: (r: Record<string, unknown>) => void) => {
      const result: Record<string, unknown> = {};
      for (const k of keys) if (k in store) result[k] = store[k];
      cb(result);
    },
    set: (items: Record<string, unknown>, cb: () => void) => {
      Object.assign(store, items);
      cb();
    },
    _store: store,
  };
  return {
    runtime: {
      lastError: null as { message: string } | null,
      sendMessage: () => {},
    },
    storage: {
      sync: storageArea,
      local: storageArea,
      onChanged: {
        addListener(
          listener: (
            changes: { [key: string]: chrome.storage.StorageChange },
            areaName: string
          ) => void
        ) {
          changeListeners.add(listener);
        },
        removeListener(
          listener: (
            changes: { [key: string]: chrome.storage.StorageChange },
            areaName: string
          ) => void
        ) {
          changeListeners.delete(listener);
        },
        emit(changes: { [key: string]: chrome.storage.StorageChange }, areaName = 'sync') {
          for (const listener of changeListeners) listener(changes, areaName);
        },
      },
    },
  };
}

beforeEach(() => {
  (global as unknown as Record<string, unknown>).chrome = buildChromeMock();
  document.body.innerHTML = '';
  mockPageChapters = null;
});
afterEach(() => {
  delete (global as unknown as Record<string, unknown>).chrome;
});

// Publishes `count` chapters as if the page-world script relayed them. Matches
// the previous DOM fixture: titles "Chapter 1..N" at minute boundaries.
function addChapterItems(_doc: Document, count: number): void {
  mockPageChapters = Array.from({ length: count }, (_, i) => ({
    title: `Chapter ${i + 1}`,
    startSeconds: i * 60,
  }));
}

// Same relay, but with caller-chosen titles so search tests can match on text.
function addNamedChapters(titles: string[]): void {
  mockPageChapters = titles.map((title, i) => ({ title, startSeconds: i * 60 }));
}

function searchInput(): HTMLInputElement {
  return document.getElementById('chapshuffle-search-input') as HTMLInputElement;
}

// Search is revealed from the header icon; the field is not mounted until then.
async function openSearch(): Promise<void> {
  (document.getElementById('chapshuffle-search-open') as HTMLButtonElement).click();
  // Preact defers effects, and revealing the field autofocuses it in one.
  await flushAll();
}

async function typeSearch(value: string): Promise<void> {
  const input = searchInput();
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await Promise.resolve();
}

function visibleTitles(): (string | null)[] {
  return Array.from(document.querySelectorAll('.chapshuffle-title')).map((el) => el.textContent);
}

function addPlayerControls(doc: Document): Element {
  const el = doc.createElement('div');
  el.className = 'ytp-right-controls';
  doc.body.appendChild(el);
  return el;
}

function addVideoElement(doc: Document): HTMLVideoElement {
  const video = doc.createElement('video');
  doc.body.appendChild(video);
  return video;
}

function dragItem(fromIndex: number, toIndex: number): void {
  const data = new Map<string, string>();
  const dataTransfer = {
    effectAllowed: '',
    dropEffect: '',
    setData: jest.fn((type: string, value: string) => data.set(type, value)),
    getData: jest.fn((type: string) => data.get(type) ?? ''),
  };
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('.chapshuffle-item'));
  const start = new Event('dragstart', { bubbles: true, cancelable: true });
  Object.defineProperty(start, 'dataTransfer', { value: dataTransfer });
  items()[fromIndex].dispatchEvent(start);

  const dragOver = new Event('dragover', { bubbles: true, cancelable: true });
  Object.defineProperty(dragOver, 'dataTransfer', { value: dataTransfer });
  items()[toIndex].dispatchEvent(dragOver);

  const drop = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer });
  items()[toIndex].dispatchEvent(drop);
}

// runOnlyPendingTimers, not runAllTimers — the activity monitor's live
// setInterval would make runAllTimers loop forever.
async function flushAll(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    jest.runOnlyPendingTimers();
    await Promise.resolve();
    await Promise.resolve();
  }
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('UIInjector — injection guard', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('does not inject when the video has fewer chapters than the configured threshold', async () => {
    addPlayerControls(document);
    addChapterItems(document, 4);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    expect(document.getElementById('chapshuffle-btn')).toBeNull();
    injector.destroy();
  });

  test('injects when a valid chapter list meets a lower configured threshold', async () => {
    (global as unknown as Record<string, unknown>).chrome = buildChromeMock({ minChapters: 2 });
    addPlayerControls(document);
    addChapterItems(document, 2);
    addVideoElement(document);
    const injector = new UIInjector(document);

    await injector.init();
    await flushAll();

    expect(document.getElementById('chapshuffle-btn')).not.toBeNull();
    expect(document.querySelectorAll('.chapshuffle-item')).toHaveLength(2);
    injector.destroy();
  });

  test('re-evaluates the current video when the activation threshold setting changes', async () => {
    const chromeMock = buildChromeMock();
    (global as unknown as Record<string, unknown>).chrome = chromeMock;
    addPlayerControls(document);
    addChapterItems(document, 4);
    addVideoElement(document);
    const injector = new UIInjector(document);

    await injector.init();
    await flushAll();
    expect(document.getElementById('chapshuffle-btn')).toBeNull();

    chromeMock.storage.onChanged.emit({
      minChapters: { oldValue: 5, newValue: 4 },
    });
    await flushAll();

    expect(document.getElementById('chapshuffle-btn')).not.toBeNull();
    injector.destroy();
  });

  test('injects toggle button when 5+ chapters are present', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    expect(document.getElementById('chapshuffle-btn')).not.toBeNull();
    injector.destroy();
  });

  test('calling inject-equivalent twice does NOT duplicate items', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    await flushAll();
    const rows = document.querySelectorAll('.chapshuffle-item');
    expect(rows.length).toBe(5);
    injector.destroy();
  });
});

describe('UIInjector — queue panel visibility', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('queue panel starts hidden', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    expect(document.getElementById('chapshuffle-queue')!.style.display).toBe('none');
    injector.destroy();
  });

  test('clicking the toggle button shows the panel', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    (document.getElementById('chapshuffle-btn') as HTMLButtonElement).click();
    expect(document.getElementById('chapshuffle-queue')!.style.display).toBe('flex');
    injector.destroy();
  });

  test('opening the panel positions it over the video', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    video.getBoundingClientRect = jest.fn(
      () =>
        ({
          x: 100,
          y: 50,
          top: 50,
          right: 900,
          bottom: 550,
          left: 100,
          width: 800,
          height: 500,
          toJSON: () => ({}),
        }) as DOMRect
    );

    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    (document.getElementById('chapshuffle-btn') as HTMLButtonElement).click();

    const panel = document.getElementById('chapshuffle-queue') as HTMLDivElement;
    expect(panel.style.top).toBe('auto');
    expect(panel.style.left).toBe('516px');
    expect(panel.style.bottom).toBe('290px');
    expect(panel.style.right).toBe('auto');
    injector.destroy();
  });

  test('clicking toggle button twice hides the panel again', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    const btn = document.getElementById('chapshuffle-btn') as HTMLButtonElement;
    btn.click();
    btn.click();
    expect(document.getElementById('chapshuffle-queue')!.style.display).toBe('none');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    injector.destroy();
  });
});

describe('UIInjector — queue content', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('renders exactly one row per chapter', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    expect(document.querySelectorAll('.chapshuffle-item').length).toBe(5);
    expect(document.querySelectorAll('.chapshuffle-drag-handle').length).toBe(5);
    injector.destroy();
  });

  test('queue item count does not change after reshuffle', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    (document.getElementById('chapshuffle-reshuffle') as HTMLButtonElement).click();
    expect(document.querySelectorAll('.chapshuffle-item').length).toBe(5);
    injector.destroy();
  });

  test('updates the active row when playback auto-advances', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    (global as unknown as Record<string, unknown>).chrome = buildChromeMock({
      shuffleEnabled: true,
    });
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    (document.getElementById('chapshuffle-btn') as HTMLButtonElement).click();

    expect(document.querySelector('.chapshuffle-active')?.getAttribute('data-index')).toBe('0');
    video.currentTime = 120;
    video.dispatchEvent(new Event('timeupdate'));

    expect(document.querySelector('.chapshuffle-active')?.getAttribute('data-index')).toBe('1');
    randomSpy.mockRestore();
    injector.destroy();
  });

  test('dragging a row before another row rearranges the queue', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    const beforeTitles = Array.from(document.querySelectorAll('.chapshuffle-title')).map(
      (el) => el.textContent
    );

    dragItem(4, 1);

    const titles = Array.from(document.querySelectorAll('.chapshuffle-title')).map(
      (el) => el.textContent
    );
    expect(titles).toEqual([
      beforeTitles[0],
      beforeTitles[4],
      beforeTitles[1],
      beforeTitles[2],
      beforeTitles[3],
    ]);
    randomSpy.mockRestore();
    injector.destroy();
  });
});

describe('UIInjector — chapter progress bar', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('progress bar width updates when video time changes', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    video.currentTime = 90;
    video.dispatchEvent(new Event('timeupdate'));

    const bar = document.getElementById('chapshuffle-progress') as HTMLElement;
    expect(bar.style.width).toBe('50%');
    randomSpy.mockRestore();
    injector.destroy();
  });
});

describe('UIInjector — exclusion editing mode', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('normal queue hides row exclusion buttons and exposes exclusion mode from the footer', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    expect(document.querySelectorAll('.chapshuffle-ban')).toHaveLength(0);
    expect(document.getElementById('chapshuffle-edit-exclusions')).not.toBeNull();
    expect(document.getElementById('chapshuffle-queue-title')?.textContent).toBe('Shuffle Queue');

    injector.destroy();
  });

  test('exclusion mode shows all chapters in original order without drag handles', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.99);
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-edit-exclusions') as HTMLButtonElement).click();
    await Promise.resolve();

    expect(document.getElementById('chapshuffle-queue')?.getAttribute('data-mode')).toBe(
      'exclusions'
    );
    expect(document.getElementById('chapshuffle-queue-title')?.textContent).toBe('Edit Exclusions');
    expect(document.querySelectorAll('.chapshuffle-drag-handle')).toHaveLength(0);
    expect(
      Array.from(document.querySelectorAll('.chapshuffle-title')).map((el) => el.textContent)
    ).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4', 'Chapter 5']);

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('clicking a row in exclusion mode removes that chapter from the playable queue', async () => {
    window.history.replaceState(null, '', '/watch?v=video-1');
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-edit-exclusions') as HTMLButtonElement).click();
    await Promise.resolve();
    const chapterThreeRow = Array.from(
      document.querySelectorAll<HTMLElement>('.chapshuffle-item')
    ).find((row) => row.querySelector('.chapshuffle-title')?.textContent === 'Chapter 3');
    chapterThreeRow?.click();
    await Promise.resolve();
    (document.getElementById('chapshuffle-exclusion-done') as HTMLButtonElement).click();
    await Promise.resolve();

    const titles = Array.from(document.querySelectorAll('.chapshuffle-title')).map(
      (el) => el.textContent
    );
    expect(titles).not.toContain('Chapter 3');

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('drafting an exclusion does not seek until Done is clicked', async () => {
    window.history.replaceState(null, '', '/watch?v=video-2');
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    const currentTitle = document.querySelector(
      '.chapshuffle-active .chapshuffle-title'
    )?.textContent;
    expect(currentTitle).toBe('Chapter 2');
    expect(video.currentTime).toBe(0);

    (document.getElementById('chapshuffle-edit-exclusions') as HTMLButtonElement).click();
    await Promise.resolve();
    const currentChapterRow = Array.from(
      document.querySelectorAll<HTMLElement>('.chapshuffle-item')
    ).find((row) => row.querySelector('.chapshuffle-title')?.textContent === currentTitle);
    currentChapterRow?.click();
    await Promise.resolve();

    expect(video.currentTime).toBe(0);

    (document.getElementById('chapshuffle-exclusion-done') as HTMLButtonElement).click();
    await Promise.resolve();

    expect(video.currentTime).toBe(120);

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('exclusion mode keeps at least one chapter included', async () => {
    window.history.replaceState(null, '', '/watch?v=video-3');
    const chromeMock = buildChromeMock();
    (global as unknown as Record<string, unknown>).chrome = chromeMock;
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-edit-exclusions') as HTMLButtonElement).click();
    await Promise.resolve();

    const rows = () => Array.from(document.querySelectorAll<HTMLElement>('.chapshuffle-item'));
    for (const row of rows().slice(0, 4)) {
      row.click();
      await Promise.resolve();
    }

    const lastIncludedRow = rows()[4];
    expect(lastIncludedRow.getAttribute('aria-disabled')).toBe('true');
    expect(lastIncludedRow.querySelector('.chapshuffle-exclusion-state')?.textContent).toBe(
      'Included'
    );

    lastIncludedRow.click();
    await Promise.resolve();

    expect(lastIncludedRow.querySelector('.chapshuffle-exclusion-state')?.textContent).toBe(
      'Included'
    );

    (document.getElementById('chapshuffle-exclusion-done') as HTMLButtonElement).click();
    await Promise.resolve();

    const queueTitles = Array.from(document.querySelectorAll('.chapshuffle-title')).map(
      (el) => el.textContent
    );
    expect(queueTitles).not.toContain('Chapter 1');
    expect(queueTitles).toContain('Chapter 5');

    injector.destroy();
  });
});

describe('UIInjector — chapter search', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const MIX = ['Intro', 'Loop (full mix)', 'Track One', 'Looped outro', 'Track Two'];

  test('search is hidden behind a header button until it is opened', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    expect(document.getElementById('chapshuffle-search-input')).toBeNull();
    expect(document.getElementById('chapshuffle-queue-title')?.textContent).toBe('Shuffle Queue');
    expect(document.getElementById('chapshuffle-search-open')).not.toBeNull();

    await openSearch();

    // The header itself becomes the field, so the title yields rather than a
    // new row appearing above the list.
    expect(document.getElementById('chapshuffle-search-input')).not.toBeNull();
    expect(document.getElementById('chapshuffle-queue-title')).toBeNull();
    expect(document.getElementById('chapshuffle-queue-header')?.dataset.searching).toBe('true');
    // Compare ids, not nodes: a failed node comparison makes jest deep-serialize
    // the DOM and overflow the stack instead of printing a usable diff.
    expect(document.activeElement?.id).toBe('chapshuffle-search-input');

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('Escape closes search and restores the full queue', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    await openSearch();
    await typeSearch('track');
    expect(document.querySelectorAll('.chapshuffle-item')).toHaveLength(2);

    searchInput().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await Promise.resolve();

    expect(document.getElementById('chapshuffle-search-input')).toBeNull();
    expect(document.querySelectorAll('.chapshuffle-item')).toHaveLength(5);

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('filters the queue by title and reports how many are shown', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    expect(visibleTitles()).toHaveLength(5);

    await openSearch();

    await typeSearch('loop');

    expect(visibleTitles().sort()).toEqual(['Loop (full mix)', 'Looped outro']);
    expect(document.getElementById('chapshuffle-search-status')?.textContent).toBe('2/5');

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('matching is case-insensitive and ignores surrounding whitespace', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    await openSearch();

    await typeSearch('  TRACK  ');

    expect(visibleTitles().sort()).toEqual(['Track One', 'Track Two']);

    randomSpy.mockRestore();
    injector.destroy();
  });

  // Regression guard: rows are addressed by their position in the queue, so a
  // filtered row must seek to its real chapter, not to the queue slot that
  // happens to share its filtered position.
  test('clicking a filtered row seeks to that chapter, not to its filtered position', async () => {
    window.history.replaceState(null, '', '/watch?v=search-seek');
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    const video = addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    const firstQueuedTitle = visibleTitles()[0];
    await openSearch();
    await typeSearch('outro');

    const rows = Array.from(document.querySelectorAll<HTMLElement>('.chapshuffle-item'));
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector('.chapshuffle-title')?.textContent).toBe('Looped outro');
    // The match must not already be sitting at queue position 0, or the test
    // would pass even with the filtered index bug.
    expect(firstQueuedTitle).not.toBe('Looped outro');

    rows[0].click();
    await Promise.resolve();

    // 'Looped outro' is the 4th chapter published, so it starts at 3 * 60.
    expect(video.currentTime).toBe(180);

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('rows are not draggable while a search is active', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    expect(
      document.querySelector<HTMLElement>('.chapshuffle-item')?.getAttribute('draggable')
    ).toBe('true');

    await openSearch();

    await typeSearch('track');

    for (const row of Array.from(document.querySelectorAll<HTMLElement>('.chapshuffle-item'))) {
      expect(row.getAttribute('draggable')).toBe('false');
    }

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('shows an empty-state message when nothing matches and clears back to the full queue', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    await openSearch();

    await typeSearch('zzz');

    expect(document.querySelectorAll('.chapshuffle-item')).toHaveLength(0);
    expect(document.getElementById('chapshuffle-search-empty')?.textContent).toContain('zzz');
    expect(document.getElementById('chapshuffle-search-status')?.textContent).toBe('0/5');

    (document.getElementById('chapshuffle-search-close') as HTMLButtonElement).click();
    await Promise.resolve();

    // Closing dismisses the field and restores the titled header.
    expect(document.getElementById('chapshuffle-search-input')).toBeNull();
    expect(document.getElementById('chapshuffle-queue-title')?.textContent).toBe('Shuffle Queue');
    expect(document.querySelectorAll('.chapshuffle-item')).toHaveLength(5);
    expect(document.getElementById('chapshuffle-search-status')).toBeNull();

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('search also filters the exclusion editor and excludes the matched chapter', async () => {
    window.history.replaceState(null, '', '/watch?v=search-exclude');
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-edit-exclusions') as HTMLButtonElement).click();
    await Promise.resolve();

    await openSearch();

    await typeSearch('loop (full');

    const rows = Array.from(document.querySelectorAll<HTMLElement>('.chapshuffle-item'));
    expect(rows).toHaveLength(1);
    rows[0].click();
    await Promise.resolve();

    (document.getElementById('chapshuffle-exclusion-done') as HTMLButtonElement).click();
    await Promise.resolve();

    // Applying exclusions drops the search so the captain is not returned to a
    // queue filtered by the term they just excluded.
    expect(document.getElementById('chapshuffle-search-status')).toBeNull();
    expect(visibleTitles()).not.toContain('Loop (full mix)');
    expect(visibleTitles()).toHaveLength(4);

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('the search term carries over when opening the exclusion editor', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    await openSearch();

    await typeSearch('track');
    (document.getElementById('chapshuffle-edit-exclusions') as HTMLButtonElement).click();
    await Promise.resolve();

    expect(searchInput().value).toBe('track');
    expect(visibleTitles()).toEqual(['Track One', 'Track Two']);

    randomSpy.mockRestore();
    injector.destroy();
  });

  test('keystrokes in the search field do not reach YouTube page shortcuts', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addNamedChapters(MIX);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    await openSearch();
    const pageListener = jest.fn();
    document.addEventListener('keydown', pageListener);

    searchInput().dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    );
    await Promise.resolve();

    expect(pageListener).not.toHaveBeenCalled();

    document.removeEventListener('keydown', pageListener);
    randomSpy.mockRestore();
    injector.destroy();
  });
});

describe('UIInjector — cleanup', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('destroy() removes all injected elements', async () => {
    const inactiveSpy = analyticsReporter.markSessionInactive as jest.Mock;
    inactiveSpy.mockClear();
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    injector.destroy();
    expect(document.getElementById('chapshuffle-btn')).toBeNull();
    expect(document.getElementById('chapshuffle-queue')).toBeNull();
    expect(inactiveSpy).toHaveBeenCalledWith('tab_closed');
  });
});

describe('UIInjector — playback telemetry eligibility', () => {
  const notifySpy = analyticsReporter.notifyEligiblePlayback as jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    notifySpy.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  async function injectWith(shuffleEnabled: boolean) {
    const chromeMock = buildChromeMock({ shuffleEnabled });
    (global as unknown as Record<string, unknown>).chrome = chromeMock;
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    return { injector, video, chromeMock };
  }

  test('playback start with Auto-advance on notifies eligible playback', async () => {
    const { injector, video } = await injectWith(true);

    video.dispatchEvent(new Event('playing'));
    await flushMicrotasks();

    expect(notifySpy).toHaveBeenCalledTimes(1);
    injector.destroy();
  });

  test('playback start with Auto-advance off does not notify', async () => {
    const { injector, video } = await injectWith(false);

    video.dispatchEvent(new Event('playing'));

    expect(notifySpy).not.toHaveBeenCalled();
    injector.destroy();
  });

  test('turning Auto-advance off detaches telemetry from later playback', async () => {
    const { injector, video, chromeMock } = await injectWith(true);

    chromeMock.storage.onChanged.emit({
      shuffleEnabled: { oldValue: true, newValue: false },
    });
    await flushAll();
    video.dispatchEvent(new Event('playing'));

    expect(notifySpy).not.toHaveBeenCalled();
    injector.destroy();
  });

  test('turning Auto-advance on during active playback notifies immediately', async () => {
    const { injector, video, chromeMock } = await injectWith(false);
    Object.defineProperty(video, 'paused', { value: false, configurable: true });

    chromeMock.storage.onChanged.emit({
      shuffleEnabled: { oldValue: false, newValue: true },
    });
    await flushAll();

    expect(notifySpy).toHaveBeenCalledTimes(1);
    injector.destroy();
  });

  test('navigation tears down the telemetry listener for the old video', async () => {
    const { injector, video } = await injectWith(true);

    document.dispatchEvent(new Event('yt-navigate-finish'));
    video.dispatchEvent(new Event('playing'));

    expect(notifySpy).not.toHaveBeenCalled();
    injector.destroy();
  });
});

describe('UIInjector — session activity refresh', () => {
  const touchSpy = analyticsReporter.touchSession as jest.Mock;
  const heartbeatSpy = analyticsReporter.notifyActivePlayback as jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    touchSpy.mockClear();
    heartbeatSpy.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  async function injectWith(shuffleEnabled: boolean) {
    const chromeMock = buildChromeMock({ shuffleEnabled });
    (global as unknown as Record<string, unknown>).chrome = chromeMock;
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();
    touchSpy.mockClear();
    return { injector, video, chromeMock };
  }

  test('qualifying playback touches the session every interval', async () => {
    const { injector, video } = await injectWith(true);

    video.dispatchEvent(new Event('playing'));
    jest.advanceTimersByTime(ACTIVITY_REFRESH_INTERVAL_MS * 2);

    expect(touchSpy).toHaveBeenCalledTimes(2);
    injector.destroy();
  });

  test('paused time does not touch the session', async () => {
    const { injector, video } = await injectWith(true);

    video.dispatchEvent(new Event('playing'));
    jest.advanceTimersByTime(ACTIVITY_REFRESH_INTERVAL_MS);
    video.dispatchEvent(new Event('pause'));
    touchSpy.mockClear();
    jest.advanceTimersByTime(ACTIVITY_REFRESH_INTERVAL_MS * 3);

    expect(touchSpy).not.toHaveBeenCalled();
    injector.destroy();
  });

  test('qualifying playback reports a heartbeat after five active minutes', async () => {
    const { injector, video } = await injectWith(true);

    video.dispatchEvent(new Event('playing'));
    jest.advanceTimersByTime(ACTIVE_PLAYBACK_HEARTBEAT_MS);
    await flushMicrotasks();

    expect(heartbeatSpy).toHaveBeenCalledWith(ACTIVE_PLAYBACK_HEARTBEAT_MS, null);
    injector.destroy();
  });

  test('Auto-advance off playback does not touch the session', async () => {
    const { injector, video } = await injectWith(false);

    video.dispatchEvent(new Event('playing'));
    jest.advanceTimersByTime(ACTIVITY_REFRESH_INTERVAL_MS * 2);

    expect(touchSpy).not.toHaveBeenCalled();
    injector.destroy();
  });

  test('turning Auto-advance off stops session touches', async () => {
    const { injector, video, chromeMock } = await injectWith(true);

    video.dispatchEvent(new Event('playing'));
    chromeMock.storage.onChanged.emit({
      shuffleEnabled: { oldValue: true, newValue: false },
    });
    await flushAll();
    touchSpy.mockClear();
    jest.advanceTimersByTime(ACTIVITY_REFRESH_INTERVAL_MS * 2);

    expect(touchSpy).not.toHaveBeenCalled();
    injector.destroy();
  });

  test('navigation stops session touches for the old video', async () => {
    const { injector, video } = await injectWith(true);

    video.dispatchEvent(new Event('playing'));
    document.dispatchEvent(new Event('yt-navigate-finish'));
    touchSpy.mockClear();
    jest.advanceTimersByTime(ACTIVITY_REFRESH_INTERVAL_MS * 2);

    expect(touchSpy).not.toHaveBeenCalled();
    injector.destroy();
  });
});

describe('UIInjector — navigation (stale queue regression)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('yt-navigate-finish removes button and queue panel from DOM', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-btn') as HTMLButtonElement).click();
    expect(document.getElementById('chapshuffle-queue')).not.toBeNull();

    document.dispatchEvent(new Event('yt-navigate-finish'));

    expect(document.getElementById('chapshuffle-btn')).toBeNull();
    expect(document.getElementById('chapshuffle-queue')).toBeNull();

    injector.destroy();
  });

  test('after yt-navigate-finish, new chapters are injected for the new video', async () => {
    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-btn') as HTMLButtonElement).click();
    const videoAItems = document.querySelectorAll('.chapshuffle-item').length;
    expect(videoAItems).toBe(5);

    document.body.innerHTML = '';
    addPlayerControls(document);
    addChapterItems(document, 8);
    addVideoElement(document);

    document.dispatchEvent(new Event('yt-navigate-finish'));

    await flushAll();

    expect(document.getElementById('chapshuffle-btn')).not.toBeNull();
    expect(document.querySelectorAll('.chapshuffle-item').length).toBe(8);

    injector.destroy();
  });

  test('a session that finishes loading after navigation cannot mount stale chapters', async () => {
    window.history.replaceState(null, '', '/watch?v=video-a');
    const chromeMock = buildChromeMock();
    const exclusionReads: Array<(result: Record<string, unknown>) => void> = [];
    chromeMock.storage.local = {
      ...chromeMock.storage.local,
      get: (_keys, callback) => exclusionReads.push(callback),
    };
    (global as unknown as Record<string, unknown>).chrome = chromeMock;

    addPlayerControls(document);
    addChapterItems(document, 5);
    addVideoElement(document);
    const injector = new UIInjector(document);
    await injector.init();
    jest.advanceTimersByTime(1000);
    await Promise.resolve();
    expect(exclusionReads).toHaveLength(1);

    document.body.innerHTML = '';
    window.history.replaceState(null, '', '/watch?v=video-b');
    addPlayerControls(document);
    addChapterItems(document, 8);
    addVideoElement(document);
    document.dispatchEvent(new Event('yt-navigate-finish'));
    jest.advanceTimersByTime(1000);
    await Promise.resolve();
    expect(exclusionReads).toHaveLength(2);

    exclusionReads[0]({ chapterExclusions: { 'video-a': [60] } });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.getElementById('chapshuffle-btn')).toBeNull();

    exclusionReads[1]({});
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.getElementById('chapshuffle-btn')).not.toBeNull();
    expect(document.querySelectorAll('.chapshuffle-item')).toHaveLength(8);

    injector.destroy();
  });

  test('mid-video resume makes the current chapter the first queue item', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    addPlayerControls(document);
    addChapterItems(document, 5);
    const video = addVideoElement(document);
    video.currentTime = 210;

    const injector = new UIInjector(document);
    await injector.init();
    await flushAll();

    (document.getElementById('chapshuffle-btn') as HTMLButtonElement).click();

    expect(document.querySelector('.chapshuffle-active')?.getAttribute('data-index')).toBe('0');
    expect(document.querySelector('.chapshuffle-active .chapshuffle-title')?.textContent).toBe(
      'Chapter 4'
    );

    video.dispatchEvent(new Event('timeupdate'));
    expect(document.querySelector('.chapshuffle-active')?.getAttribute('data-index')).toBe('0');

    jest.mocked(Math.random).mockRestore();
    injector.destroy();
  });
});

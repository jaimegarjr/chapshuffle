// pageChapters runs in the MAIN world and relays chapters over postMessage as a
// side effect of being loaded, so each case sets up the page, loads the module
// in isolation, and reads what it posted.

interface RelayChapter {
  title: string;
  startSeconds: number;
}

const CURRENT = 'currentVid11';
const PREVIOUS = 'previousVid';

/** Builds the nested YouTube blob shape the reader walks. */
function blob(videoId: string, chapters: RelayChapter[]): Record<string, unknown> {
  return {
    currentVideoEndpoint: { watchEndpoint: { videoId } },
    playerOverlays: {
      playerOverlayRenderer: {
        decoratedPlayerBarRenderer: {
          decoratedPlayerBarRenderer: {
            playerBar: {
              multiMarkersPlayerBarRenderer: {
                markersMap: [
                  {
                    value: {
                      chapters: chapters.map((c) => ({
                        chapterRenderer: {
                          title: { simpleText: c.title },
                          timeRangeStartMillis: c.startSeconds * 1000,
                        },
                      })),
                    },
                  },
                ],
              },
            },
          },
        },
      },
    },
  };
}

const componentChapters: RelayChapter[] = [
  { title: 'Current One', startSeconds: 0 },
  { title: 'Current Two', startSeconds: 90 },
];
const globalChapters: RelayChapter[] = [{ title: 'Stale One', startSeconds: 0 }];

function setWatchComponent(data: unknown): void {
  const el = document.createElement('ytd-watch-flexy');
  (el as Element & { data?: unknown }).data = data;
  document.body.appendChild(el);
}

function setGlobal(data: unknown): void {
  (window as unknown as Record<string, unknown>).ytInitialData = data;
}

/** Loads the module fresh and returns every chapter payload it posted. */
function relayedChapters(): (RelayChapter[] | null)[] {
  const posted: (RelayChapter[] | null)[] = [];
  const spy = jest.spyOn(window, 'postMessage').mockImplementation(((message: unknown) => {
    const msg = message as { source?: string; type?: string; chapters?: RelayChapter[] | null };
    if (msg?.source === 'chapshuffle' && msg.type === 'chapters') posted.push(msg.chapters ?? null);
  }) as typeof window.postMessage);

  jest.isolateModules(() => {
    require('../../src/youtube/pageChapters');
  });

  spy.mockRestore();
  return posted;
}

beforeEach(() => {
  document.body.innerHTML = '';
  delete (window as unknown as Record<string, unknown>).ytInitialData;
  window.history.replaceState(null, '', `/watch?v=${CURRENT}`);
});

describe('pageChapters — chapter source selection', () => {
  // The reported bug: after an in-page navigation YouTube leaves the global
  // pointing at the previous video while the watch component is already current.
  test('prefers the current watch component over a stale global', () => {
    setWatchComponent(blob(CURRENT, componentChapters));
    setGlobal(blob(PREVIOUS, globalChapters));

    expect(relayedChapters()[0]).toEqual(componentChapters);
  });

  test('falls back to the global when no watch component is present', () => {
    setGlobal(blob(CURRENT, globalChapters));

    expect(relayedChapters()[0]).toEqual(globalChapters);
  });

  // A stale first source must be skipped rather than ending the search, or it
  // would mask a current source later in the list.
  test('skips a stale watch component and still finds a current global', () => {
    setWatchComponent(blob(PREVIOUS, componentChapters));
    setGlobal(blob(CURRENT, globalChapters));

    expect(relayedChapters()[0]).toEqual(globalChapters);
  });

  test('relays nothing when every source describes a different video', () => {
    setWatchComponent(blob(PREVIOUS, componentChapters));
    setGlobal(blob(PREVIOUS, globalChapters));

    expect(relayedChapters()[0]).toBeNull();
  });

  test('relays nothing when the URL carries no video id', () => {
    window.history.replaceState(null, '', '/results?search_query=anything');
    setWatchComponent(blob(CURRENT, componentChapters));
    setGlobal(blob(CURRENT, globalChapters));

    expect(relayedChapters()[0]).toBeNull();
  });

  test('relays nothing when no source exists at all', () => {
    expect(relayedChapters()[0]).toBeNull();
  });

  test('re-reads its sources on in-page navigation', () => {
    setWatchComponent(blob(PREVIOUS, componentChapters));
    setGlobal(blob(PREVIOUS, globalChapters));

    const posted: (RelayChapter[] | null)[] = [];
    const spy = jest.spyOn(window, 'postMessage').mockImplementation(((message: unknown) => {
      const msg = message as { source?: string; type?: string; chapters?: RelayChapter[] | null };
      if (msg?.source === 'chapshuffle' && msg.type === 'chapters')
        posted.push(msg.chapters ?? null);
    }) as typeof window.postMessage);

    jest.isolateModules(() => {
      require('../../src/youtube/pageChapters');
    });
    expect(posted[0]).toBeNull();

    // YouTube swaps the component data in, then announces the navigation.
    document.body.innerHTML = '';
    setWatchComponent(blob(CURRENT, componentChapters));
    document.dispatchEvent(new Event('yt-navigate-finish'));

    expect(posted[posted.length - 1]).toEqual(componentChapters);
    spy.mockRestore();
  });
});

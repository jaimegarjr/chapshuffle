# Chap Shuffle

Chap Shuffle is a Chrome extension that plays the chapters of a YouTube video
in random order. Try it on a concert recording with a chapter for each song.

<p align="center">
  <img src="shared/branding/images/small-promo-tile.png" alt="Chap Shuffle banner">
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/chap-shuffle/dabkcpempohenngjmnaakjaajidnepda"><img alt="Chrome — 111+" src="https://img.shields.io/badge/Chrome-111%2B-bdeaf2?style=for-the-badge&amp;logo=googlechrome&amp;logoColor=white"></a>
  <a href="https://github.com/jaimegarjr/chapshuffle/releases/latest"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/jaimegarjr/chapshuffle?style=for-the-badge&amp;color=fff2b3&amp;logo=github"></a>
  <a href="Justfile#L28-L30"><img alt="Build — from source" src="https://img.shields.io/badge/build-from%20source-d8c2ff?style=for-the-badge&amp;logo=github&amp;logoColor=white"></a>
  <a href="https://ko-fi.com/jaimegarjr"><img alt="Donate on Ko-fi" src="https://img.shields.io/badge/Donate-ffcab8?style=for-the-badge&amp;logo=kofi&amp;logoColor=white&amp;labelColor=555555"></a>
</p>

## Shuffle your first video

1. In Chrome 111 or later, open [Chap Shuffle in the Chrome Web Store](https://chromewebstore.google.com/detail/chap-shuffle/dabkcpempohenngjmnaakjaajidnepda) and click **Add to Chrome**.
2. Confirm the installation. On the welcome page, click **Try Chap Shuffle** to open a sample video on YouTube.
3. Click the shuffle button in the YouTube player to open **Shuffle Queue**.
4. Click a chapter to jump to it. When it ends, playback continues with the next chapter in the queue.

To change the order, drag a chapter or click **Reshuffle**. Use the arrows to
skip to the previous or next chapter.

## Try another video

By default, the shuffle button appears on videos with at least five chapters.
For shorter lists, open Chap Shuffle from Chrome's **Extensions** menu and
lower **Min. chapters**. You can also turn off **Auto-advance** or choose
what happens under **When queue ends**.

Chap Shuffle reads chapter data on YouTube and saves your settings with Chrome
Sync. Usage analytics are off by default. See the [privacy policy](https://jaimegarjr.github.io/chapshuffle/#privacy)
for details about permissions and optional analytics.

## Build from source

With Node.js, Yarn, and `just` installed, run these commands from the repository root.

```sh
just install
just build
```

Open `chrome://extensions` in Chrome. Turn on **Developer mode**, click
**Load unpacked**, and select the generated `dist/` folder.

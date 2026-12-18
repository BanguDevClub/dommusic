# DOM Music

> **Interactive 8-bit chiptune web player** powered by the native **Web Audio API (`AudioContext`)** — zero audio sample files, 100% real-time browser synthesis, reactive canvas visual effects, and a live **now-playing & up-next chord progression stage**.

[![Repository](https://img.shields.io/badge/GitHub-BanguDevClub%2Fdommusic-181717?style=for-the-badge&logo=github)](https://github.com/BanguDevClub/dommusic)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Biome](https://img.shields.io/badge/Biome.js-2.4-60A5FA?style=for-the-badge&logo=biome&logoColor=white)](https://biomejs.dev/)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio-API-38F29C?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)

---

## Features

- **Real-Time Web Audio 8-Bit Synth Engine**
  - Custom `PeriodicWave` **25%** and **12.5% pulse oscillators**, square, sawtooth, and triangle voices.
  - Pseudo-LFSR stepped **noise generator** for authentic 8-bit kicks, snares, hi-hats, metallic clangs, and crashes.
  - Lookahead scheduler (`AudioContext.currentTime`) for tight, jitter-free timing.
  - Master FX rack: **Waveshaper Crunch/Overdrive**, dynamic **Lowpass Filter**, tempo-synced **Feedback Echo**, and **Dynamics Compressor**.
- **Interactive Live Visual Effects**
  - Switch between **Spectrum Bars + Waveform**, **CRT Phosphor Oscilloscope**, and **8-Bit LED Matrix**.
  - Beat-reactive mood glow, perspective synth grid, floating particles, and section transition flash rings.
- **Live Chord Progression Stage**
  - Displays the **previous**, **now playing**, and **next 4 upcoming chords** with beats-away countdowns and section-change tags.
  - Shows **chord symbol**, **quality** (`Major`, `Minor`, `Dominant 7th`, etc.), **Roman numeral**, **individual note pills**, and a **live chord progress bar**.
  - **2-octave illuminated mini piano keyboard** highlighting active chord notes in real time (root in gold).
- **Section-Aware Scrubber & Mixer**
  - Color-coded clickable timeline displaying **Intro → Verse → Chorus → Bridge → Drop → Outro**.
  - One-click quick jump buttons for `VERSE`, `CHORUS`, `BRIDGE`, and `DROP`.
  - Per-channel live mute mixer (`LEAD`, `CHORDS`, `BASS`, `DRUMS`) with real-time LED activity meters.
  - Tempo speed control (`0.75x`, `1x`, `1.25x`, `1.5x`), shuffle, loop, volume/mute, search, and mood filters.
- **Keyboard Shortcuts**
  - `Space` Play/Pause · `←` / `→` Prev/Next Track · `M` Mute · `L` Loop · `S` Shuffle · `1–9` Jump to Song

---

## 9 Original 8-Bit Songs

Every track is **over 1 minute long** (`1:22` – `1:32`) and structured with distinct **Verse**, **Chorus**, **Bridge** (with build-up risers), and **Drop** sections.

| #   | Track                | Mood       | Key               | BPM | Length | Structure                                                         |
| --- | -------------------- | ---------- | ----------------- | --- | ------ | ----------------------------------------------------------------- |
| 01  | **Pixel Sunrise**    | Happy      | C Major           | 132 | 1:27   | Intro · Verse · Chorus · Bridge · Drop · Chorus · Outro           |
| 02  | **Coin Fountain**    | Happy      | G Major           | 144 | 1:26   | Intro · Verse · Chorus · Verse 2 · Bridge · Drop · Chorus · Outro |
| 03  | **Cloud Hop Parade** | Happy      | F Major / Lydian  | 128 | 1:30   | Intro · Verse · Chorus · Bridge · Drop · Chorus · Outro           |
| 04  | **Piston Foundry**   | Industrial | E Phrygian        | 126 | 1:31   | Intro · Verse · Chorus · Bridge · Drop · Verse 2 · Outro          |
| 05  | **Rust Relay**       | Industrial | D Minor           | 136 | 1:24   | Intro · Verse · Chorus · Bridge · Drop · Chorus · Outro           |
| 06  | **Voltage Hammer**   | Industrial | A Phrygian Dom.   | 140 | 1:22   | Intro · Verse · Chorus · Bridge · Drop · Chorus · Outro           |
| 07  | **Crypt of Signals** | Dark       | C Harmonic Min.   | 110 | 1:27   | Intro · Verse · Chorus · Bridge · Drop · Outro                    |
| 08  | **Obsidian Circuit** | Dark       | F# Minor          | 118 | 1:29   | Intro · Verse · Chorus · Bridge · Drop · Chorus · Outro           |
| 09  | **Void Terminal**    | Dark       | B Minor / Locrian | 104 | 1:32   | Intro · Verse · Chorus · Bridge · Drop · Outro                    |

---

## Quick Start

```bash
git clone https://github.com/BanguDevClub/dommusic.git
cd dommusic
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`) and press **Play** (browsers unlock `AudioContext` on the first user gesture).

---

## QoL Commands (`npm`)

| Command                | Description                                                          |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run dev`          | Start the Vite dev server                                            |
| `npm run build`        | Typecheck and build production bundle into `dist/`                   |
| `npm run preview`      | Preview the production build locally                                 |
| `npm run lint`         | Run Biome.js linter                                                  |
| `npm run lint:fix`     | Run Biome.js linter with safe auto-fixes                             |
| `npm run format`       | Format code with Biome.js                                            |
| `npm run format:check` | Check formatting without modifying files                             |
| `npm run check`        | Run Biome lint + format + import sorting check                       |
| `npm run check:fix`    | Auto-fix lint, formatting, and import order via Biome                |
| `npm run typecheck`    | Run strict TypeScript checking (`tsc --noEmit`)                      |
| `npm run test`         | Run Vitest unit tests                                                |
| `npm run test:watch`   | Run Vitest in interactive watch mode                                 |
| `npm run knip`         | Detect unused files, exports, and dependencies                       |
| `npm run validate`     | Full quality gate: `check` → `typecheck` → `test` → `knip` → `build` |
| `npm run clean`        | Remove build artifacts, Vite cache, and coverage                     |
| `npm run clean:all`    | Remove build artifacts and `node_modules/`                           |
| `npm run reinstall`    | Clean everything and perform a fresh `npm install`                   |
| `npm run audit:deps`   | Run `npm audit` security scan                                        |
| `npm run outdated`     | Check for outdated npm packages                                      |

---

## Modern Tooling & Popular Alternatives

DOM Music uses **Biome.js**, **Vite**, **TypeScript**, **Vitest**, and **Knip**. Here is how they compare with other modern popular alternatives in the JS/TS ecosystem:

| Category                   | Used Here                                                  | Modern Alternatives                                                       | Why Consider Alternatives?                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Linter + Formatter**     | **[Biome.js](https://biomejs.dev/)** (Rust, single binary) | **[Oxc (`oxlint` + `oxfmt`)](https://oxc.rs/)**                           | Modular Rust toolchain with ESLint JS plugin compatibility and Prettier-compatible formatting (`oxfmt`). Stick with **Biome** for zero-config all-in-one simplicity; consider **Oxc** if migrating an ESLint-heavy repo. |
| **Bundler / Dev Server**   | **[Vite](https://vite.dev/)**                              | **[Rolldown](https://rolldown.rs/)**, **[Rsbuild](https://rsbuild.dev/)** | **Rolldown** is the Rust Rollup-compatible bundler built for Vite's core; **Rsbuild** (powered by Rspack) shines for Webpack-plugin compatibility and Module Federation.                                                 |
| **Test Runner**            | **[Vitest](https://vitest.dev/)**                          | **Node Test Runner (`node --test`)**, **Playwright**                      | Vitest shares Vite's transform pipeline seamlessly; Node's built-in test runner needs zero dependencies; Playwright handles real-browser E2E testing.                                                                    |
| **Dead Code / Hygiene**    | **[Knip](https://knip.dev/)**                              | **ts-prune**, **depcheck**                                                | Knip unifies unused files, exports, types, and dependencies in one graph pass.                                                                                                                                           |
| **Git Hooks** _(optional)_ | —                                                          | **[Lefthook](https://github.com/evilmartians/lefthook)**, **Husky**       | Lefthook is a fast Go-based Git hooks manager that runs checks in parallel before commits/pushes.                                                                                                                        |

---

## Project Structure

```text
dommusic/
├── index.html                  # SEO metatags, Open Graph, JSON-LD, fonts
├── biome.json                  # Biome.js lint, format & import organization
├── knip.json                   # Dead-code & unused dependency detection
├── tsconfig.json               # Strict TypeScript config
├── vite.config.ts              # Vite + Vitest config
├── public/
│   └── favicon.svg             # Branded equalizer SVG icon
├── src/
│   ├── main.ts                 # App entrypoint
│   ├── audio/
│   │   └── engine.ts           # Web Audio API 8-bit synth & lookahead scheduler
│   ├── music/
│   │   ├── types.ts            # Music, chord, section, synth & snapshot types
│   │   ├── theory.ts           # Chord parser, MIDI/Hz math, timeline lookup
│   │   ├── composer.ts         # Structured Verse/Chorus/Bridge/Drop builder
│   │   └── songs/
│   │       ├── happy.ts        # 3 Happy 8-bit tracks
│   │       ├── industrial.ts   # 3 Industrial 8-bit tracks
│   │       ├── dark.ts         # 3 Dark 8-bit tracks
│   │       └── index.ts        # Song catalog & mood color themes
│   └── ui/
│       ├── icons.ts            # Inline SVG icons
│       ├── visualizer.ts       # High-DPI Canvas visualizer (Bars / Scope / LED)
│       ├── playerApp.ts        # Interactive DOM player & live chord stage
│       └── styles.css          # Dark studio theme & mood CSS variables
└── tests/
    └── music.test.ts           # Unit tests for theory & all 9 tracks
```

---

## License

MIT © [BanguDevClub](https://github.com/BanguDevClub/dommusic)

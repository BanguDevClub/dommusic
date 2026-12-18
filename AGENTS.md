# AGENTS.md — DOM Music

Guidance for AI coding agents and contributors working in this repository.

## Project Context

**DOM Music** (`https://github.com/BanguDevClub/dommusic`) is a zero-runtime-dependency 8-bit chiptune web player powered by the native **Web Audio API (`AudioContext`)**, **Vanilla TypeScript + DOM**, **Canvas 2D**, and **Vite**, deployed as static assets on **Cloudflare Workers** (`dommusic`).

- **Package manager**: `npm` (do not introduce `pnpm-lock.yaml`, `yarn.lock`, or `bun.lock`)
- **Runtime dependencies**: intentionally none — keep all synthesis, UI, icons, and visuals native to browser APIs
- **Code quality**: **Biome.js** (lint, format, import organization), strict **TypeScript**, **Vitest**, and **Knip**
- **Deployment target**: Cloudflare Worker named `dommusic` serving `./dist` via [wrangler.jsonc](./wrangler.jsonc)

## Architecture Map

```text
src/
├── main.ts                 # App entrypoint mounting DomMusicApp on #app
├── audio/
│   └── engine.ts           # ChiptuneEngine: Web Audio API synth, FX chain & lookahead scheduler
├── music/
│   ├── types.ts            # Shared domain types (Mood, SectionType, Song, ChordEvent, Snapshot)
│   ├── theory.ts           # MIDI/Hz conversion, chord parser, timeline lookup helpers
│   ├── composer.ts         # Declarative buildSong() generator (bass/arp/melody/drums/risers)
│   └── songs/
│       ├── happy.ts        # 3 happy chiptune tracks (Pixel Sunrise, Coin Fountain, Cloud Hop Parade)
│       ├── industrial.ts   # 3 industrial tracks (Piston Foundry, Rust Relay, Voltage Hammer)
│       ├── dark.ts         # 3 dark tracks (Crypt of Signals, Obsidian Circuit, Void Terminal)
│       └── index.ts        # SONGS catalog & MOOD_THEMES palette definitions
└── ui/
    ├── icons.ts            # Inline SVG icons
    ├── visualizer.ts       # High-DPI Canvas 2D renderer (spectrum / scope / matrix modes)
    ├── playerApp.ts        # DOM controller, live chord stage, mini piano, mixer & library
    └── styles.css          # Dark studio theme with mood CSS custom properties

tests/
└── music.test.ts           # Vitest suite verifying theory helpers & all 9 song invariants
```

## Non-Negotiable Invariants

When adding or modifying songs or audio code, keep these invariants passing:

1. **Catalog balance**: 9 songs total — 3 `happy`, 3 `industrial`, 3 `dark` — with unique `id` values and sequential `index` (`1..9`).
2. **Song length**: Every song must be **>= 60 seconds** long (`durationSeconds >= 60`).
3. **Song structure**: Every song must include **`verse`**, **`chorus`**, **`bridge`**, and **`drop`** sections (plus optional `intro` / `outro`).
4. **Chord timeline continuity**: Chords must have zero gaps/overlaps (`startBeat` strictly sequential, total chord beats equal `totalBeats`) and every chord symbol must parse cleanly via `parseChord()` with valid frequencies.
5. **Verified by tests**: Keep [tests/music.test.ts](./tests/music.test.ts) updated if catalog rules or counts intentionally change.

## Best Practices

### Web Audio & Scheduling

- **Lazy `AudioContext` creation**: Create/resume `AudioContext` only inside user-gesture handlers (`play()`), never on module load.
- **Audio-clock scheduling**: Schedule oscillators and noise buffers ahead using `ctx.currentTime` (lookahead window in `engine.ts`), never via naive `setTimeout` note firing.
- **Resource safety**: Always stop scheduled oscillators (`osc.stop(...)`) and disconnect/close resources cleanly in `dispose()`. Avoid leaking `requestAnimationFrame` loops or `ResizeObserver` instances.
- **Gain staging**: Keep per-note gain conservative and route through the master `DynamicsCompressorNode` to avoid digital clipping when channels stack.

### UI, Rendering & Accessibility

- **DOM performance**: In the `requestAnimationFrame` loop (`playerApp.ts`), only rebuild inner HTML when keys actually change (e.g., `lastChordKey`, `lastSectionKey`, `lastTrackPlayingKey`). Update bar widths and LED styles directly.
- **Mood theming**: Drive accent colors through CSS custom properties (`--accent`, `--accent-2`, `--accent-3`, `--accent-glow`) rather than hardcoding hex colors per component.
- **Accessibility**: Maintain `aria-label`, `title`, keyboard shortcuts (`Space`, `←/→`, `M`, `L`, `S`, `1–9`), visible `:focus-visible` outlines, and `<title>` inside standalone SVGs (`public/favicon.svg`).
- **SEO**: Keep meta tags, Open Graph, Twitter Card tags, canonical URL, and JSON-LD in `index.html` accurate when changing branding or hosting URLs.

### TypeScript, Biome & Knip

- **Strict TS**: `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, and `noUnusedParameters` are enabled. Avoid `any` (enforced by Biome) and avoid unnecessary non-null assertions (`!`).
- **Minimal public surface**: Only export symbols imported by other modules or tests — `knip` flags unused exports, files, and dependencies. Keep individual song constants and internal composer types private to their module.
- **CSS order**: Keep lower-specificity element selectors (e.g., `.beat-dots > span`) above higher-specificity pseudo-class selectors (e.g., `.brand-bars > span:nth-child(1)`) to satisfy Biome's `noDescendingSpecificity` rule with zero warnings.
- **Formatting**: Run `npm run check:fix` after edits. Biome formats `.ts`, `.js`, `.json`, `.jsonc`, `.css`, and `.md` tables.

## Essential Commands

| Task                                  | Command              |
| ------------------------------------- | -------------------- |
| Dev server                            | `npm run dev`        |
| Auto-fix lint, format & imports       | `npm run check:fix`  |
| Full validation gate (CI-equivalent)  | `npm run validate`   |
| Typecheck only                        | `npm run typecheck`  |
| Unit tests                            | `npm run test`       |
| Dead code / unused exports check      | `npm run knip`       |
| Production build (`dist/`)            | `npm run build`      |
| Local Cloudflare Worker preview       | `npm run cf:dev`     |
| Dry-run Cloudflare Worker deploy      | `npm run cf:dry-run` |
| Deploy Cloudflare Worker (`dommusic`) | `npm run cf:deploy`  |
| Clean build/cache artifacts           | `npm run clean`      |
| Full clean + reinstall                | `npm run reinstall`  |

## Cloudflare Workers Deployment (`wrangler.jsonc`)

- **Worker name**: `dommusic` (serving static Vite output from `./dist` with `not_found_handling: "single-page-application"`).
- Always build before deploying (`npm run cf:deploy` runs `npm run build && wrangler deploy`).
- Do **not** commit `.wrangler/`, `dist/`, `.env*`, or Cloudflare API tokens.
- If adding server-side API routes later, add a `main` worker entry (e.g., `./src/worker.ts`) and configure `assets.binding: "ASSETS"` plus `assets.run_worker_first: ["/api/*"]` in `wrangler.jsonc`, and update `knip.json` / `tsconfig.json` accordingly.
- When changing `wrangler.jsonc`, validate with `npm run cf:dry-run`.

## Verification Checklist Before Finishing Changes

1. Run `npm run validate` (runs `biome check`, `tsc --noEmit`, `vitest run`, `knip`, and `vite build`) — expect **0 errors and 0 warnings**.
2. If you touched `wrangler.jsonc`, `index.html`, or build config, also run `npm run cf:dry-run`.
3. Update `README.md` if track durations, BPMs, commands, or deployment details changed.

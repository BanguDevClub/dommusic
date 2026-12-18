import { ChiptuneEngine } from "../audio/engine";
import { MOOD_THEMES, SONGS } from "../music/songs";
import { formatTime } from "../music/theory";
import type {
  ChannelId,
  Mood,
  PlaybackSnapshot,
  SectionType,
  Song,
  VisualizerMode,
} from "../music/types";
import { ICONS } from "./icons";
import { AudioVisualizer } from "./visualizer";

const REPO_URL = "https://github.com/BanguDevClub/dommusic";

const WHITE_NOTES = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23] as const;
const WHITE_LABELS = [
  "C",
  "D",
  "E",
  "F",
  "G",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "A",
  "B",
] as const;
const BLACK_KEYS: readonly { semitone: number; leftPercent: number }[] = [
  { semitone: 1, leftPercent: (1 / 14) * 100 },
  { semitone: 3, leftPercent: (2 / 14) * 100 },
  { semitone: 6, leftPercent: (4 / 14) * 100 },
  { semitone: 8, leftPercent: (5 / 14) * 100 },
  { semitone: 10, leftPercent: (6 / 14) * 100 },
  { semitone: 13, leftPercent: (8 / 14) * 100 },
  { semitone: 15, leftPercent: (9 / 14) * 100 },
  { semitone: 18, leftPercent: (11 / 14) * 100 },
  { semitone: 20, leftPercent: (12 / 14) * 100 },
  { semitone: 22, leftPercent: (13 / 14) * 100 },
];

const CHANNELS: readonly { id: ChannelId; label: string }[] = [
  { id: "lead", label: "LEAD" },
  { id: "harmony", label: "CHORDS" },
  { id: "bass", label: "BASS" },
  { id: "drums", label: "DRUMS" },
];

const TEMPO_RATES = [0.75, 1, 1.25, 1.5] as const;
const CORE_SECTIONS: readonly SectionType[] = ["verse", "chorus", "bridge", "drop"];

export class DomMusicApp {
  private root: HTMLElement;
  private engine: ChiptuneEngine;
  private visualizer: AudioVisualizer | null = null;
  private rafId: number | null = null;

  private activeMoodFilter: Mood | "all" = "all";
  private searchQuery = "";
  private lastChordKey = "";
  private lastSectionKey = "";
  private lastTrackPlayingKey = "";

  // DOM refs
  private statusDot!: HTMLElement;
  private statusText!: HTMLElement;
  private moodPill!: HTMLElement;
  private keyPill!: HTMLElement;
  private bpmPill!: HTMLElement;
  private durPill!: HTMLElement;
  private trackTitle!: HTMLElement;
  private trackTagline!: HTMLElement;
  private liveSectionBadge!: HTMLElement;
  private vizBarText!: HTMLElement;
  private beatDots!: NodeListOf<HTMLElement>;

  private chordPrevSymbol!: HTMLElement;
  private chordPrevRoman!: HTMLElement;
  private chordNowSymbol!: HTMLElement;
  private chordNowQuality!: HTMLElement;
  private chordNowRoman!: HTMLElement;
  private chordNotePills!: HTMLElement;
  private chordProgressFill!: HTMLElement;
  private chordNextList!: HTMLElement;
  private pianoKeys!: HTMLElement;

  private timelineTrack!: HTMLElement;
  private timelineProgress!: HTMLElement;
  private currentTimeEl!: HTMLElement;
  private totalTimeEl!: HTMLElement;
  private sectionJumps!: HTMLElement;

  private playBtn!: HTMLButtonElement;
  private shuffleBtn!: HTMLButtonElement;
  private loopBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private volumeSlider!: HTMLInputElement;
  private tempoButtons!: NodeListOf<HTMLButtonElement>;

  private channelButtons = new Map<ChannelId, HTMLButtonElement>();
  private channelLeds = new Map<ChannelId, HTMLElement>();
  private crunchBtn!: HTMLButtonElement;
  private echoBtn!: HTMLButtonElement;
  private filterSlider!: HTMLInputElement;
  private filterValueEl!: HTMLElement;

  private trackListEl!: HTMLElement;
  private libraryCountEl!: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    const firstSong = SONGS[0];
    if (!firstSong) {
      throw new Error("No songs loaded in DOM Music");
    }
    this.engine = new ChiptuneEngine(firstSong, () => this.handleTrackEnded());
    this.renderShell();
    this.bindEvents();
    this.applyTheme(firstSong);
    this.syncTrackUI(firstSong);
    this.renderLibrary();
    this.startLoop();
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <div class="brand">
            <div class="brand-mark" aria-hidden="true">
              <div class="brand-bars"><span></span><span></span><span></span><span></span></div>
            </div>
            <div>
              <div class="brand-title-row">
                <h1>DOM Music</h1>
                <span class="pixel-badge">8-BIT WEB AUDIO</span>
              </div>
              <p class="brand-sub">9 AI-composed chiptunes synthesized live in your browser with AudioContext.</p>
            </div>
          </div>

          <div class="topbar-actions">
            <span class="status-chip">
              <span class="status-dot" data-el="statusDot"></span>
              <span data-el="statusText">SYNTH READY</span>
            </span>
            <a class="github-link" href="${REPO_URL}" target="_blank" rel="noopener noreferrer" aria-label="View DOM Music on GitHub">
              ${ICONS.github}
              <span>GitHub</span>
            </a>
          </div>
        </header>

        <main class="studio-grid">
          <!-- Left: Interactive Player Deck -->
          <section class="panel player-deck" aria-label="Audio Player">
            <div class="track-header">
              <div>
                <div class="track-meta-top">
                  <span class="mood-pill happy" data-el="moodPill">Happy</span>
                  <span class="meta-pill" data-el="keyPill">C Major</span>
                  <span class="meta-pill" data-el="bpmPill">132 BPM</span>
                  <span class="meta-pill" data-el="durPill">1:27</span>
                </div>
                <h2 class="track-title" data-el="trackTitle">Pixel Sunrise</h2>
                <p class="track-tagline" data-el="trackTagline">Bouncy arcade daylight over sparkling square-wave hills.</p>
              </div>
              <div class="section-badge-live" data-el="liveSectionBadge" data-section="intro">INTRO</div>
            </div>

            <!-- Visualizer Canvas -->
            <div class="visualizer-wrap">
              <canvas class="visualizer-canvas" data-el="vizCanvas" aria-label="Live audio visualizer"></canvas>
              <div class="visualizer-overlay-top">
                <div class="viz-hud">
                  <span data-el="vizBarText">BAR 01</span>
                  <span class="beat-dots" data-el="beatDots">
                    <span></span><span></span><span></span><span></span>
                  </span>
                </div>
                <div class="viz-mode-switch" role="group" aria-label="Visualizer mode">
                  <button class="viz-mode-btn active" type="button" data-viz="spectrum" title="Spectrum Bars">${ICONS.spectrum}<span>BARS</span></button>
                  <button class="viz-mode-btn" type="button" data-viz="scope" title="Oscilloscope">${ICONS.scope}<span>SCOPE</span></button>
                  <button class="viz-mode-btn" type="button" data-viz="matrix" title="LED Matrix">${ICONS.matrix}<span>LED</span></button>
                </div>
              </div>
            </div>

            <!-- Live Chord Progression Stage -->
            <section class="chord-stage" aria-label="Live chord progression">
              <div class="chord-stage-header">
                <span class="stage-label">Live Chord Stage — Now Playing &amp; Up Next</span>
                <span class="stage-label" style="color: var(--accent-3);">Root highlighted in gold</span>
              </div>

              <div class="chord-stage-grid">
                <div class="chord-prev-card">
                  <span class="stage-label">PREV</span>
                  <span class="chord-prev-symbol" data-el="chordPrevSymbol">—</span>
                  <span class="chord-prev-roman" data-el="chordPrevRoman"></span>
                </div>

                <div class="chord-now-card">
                  <div class="chord-now-top">
                    <span class="now-pill">● NOW PLAYING</span>
                    <span class="chord-roman-badge" data-el="chordNowRoman">I</span>
                  </div>
                  <div class="chord-now-main">
                    <span class="chord-now-symbol" data-el="chordNowSymbol">C</span>
                    <span class="chord-now-quality" data-el="chordNowQuality">Major</span>
                  </div>
                  <div class="chord-note-pills" data-el="chordNotePills"></div>
                  <div class="chord-progress-track">
                    <div class="chord-progress-fill" data-el="chordProgressFill"></div>
                  </div>
                </div>

                <div class="chord-next-wrap">
                  <span class="stage-label">NEXT CHORDS</span>
                  <div class="chord-next-list" data-el="chordNextList"></div>
                </div>
              </div>

              <div class="piano-wrap" aria-label="Active chord notes keyboard">
                <div class="piano-keys" data-el="pianoKeys"></div>
              </div>
            </section>

            <!-- Interactive Section Scrubber -->
            <div class="timeline-box">
              <div class="timeline-track" data-el="timelineTrack" role="slider" aria-label="Song timeline scrubber" tabindex="0"></div>
              <div class="timeline-footer">
                <div class="time-readout">
                  <strong data-el="currentTime">0:00</strong> / <span data-el="totalTime">1:27</span>
                </div>
                <div class="section-jumps" data-el="sectionJumps" aria-label="Jump to section"></div>
              </div>
            </div>

            <!-- Transport Controls -->
            <div class="transport-row">
              <div class="transport-buttons">
                <button class="icon-btn" type="button" data-el="shuffleBtn" title="Shuffle (S)" aria-label="Toggle shuffle">${ICONS.shuffle}</button>
                <button class="icon-btn" type="button" data-el="prevBtn" title="Previous track (←)" aria-label="Previous track">${ICONS.prev}</button>
                <button class="play-btn" type="button" data-el="playBtn" title="Play / Pause (Space)" aria-label="Play">${ICONS.play}</button>
                <button class="icon-btn" type="button" data-el="nextBtn" title="Next track (→)" aria-label="Next track">${ICONS.next}</button>
                <button class="icon-btn active" type="button" data-el="loopBtn" title="Loop (L)" aria-label="Toggle loop">${ICONS.loop}</button>
              </div>

              <div class="transport-right">
                <div class="control-group" aria-label="Tempo speed">
                  <span>SPD</span>
                  <div class="tempo-select-group">
                    ${TEMPO_RATES.map(
                      (rate) =>
                        `<button class="tempo-btn${rate === 1 ? " active" : ""}" type="button" data-tempo="${rate}">${rate}x</button>`,
                    ).join("")}
                  </div>
                </div>

                <div class="control-group">
                  <button class="icon-btn" type="button" data-el="muteBtn" title="Mute (M)" aria-label="Toggle mute" style="width:34px;height:34px;border-radius:10px;">${ICONS.volume}</button>
                  <input class="volume-slider" type="range" min="0" max="1" step="0.01" value="0.78" data-el="volumeSlider" aria-label="Master volume" />
                </div>
              </div>
            </div>

            <!-- Channel Mixer & Synth FX -->
            <div class="mixer-rack" aria-label="8-bit channel mixer and effects">
              <div class="mixer-channels">
                ${CHANNELS.map(
                  (ch) => `
                    <button class="channel-btn" type="button" data-channel="${ch.id}" title="Toggle ${ch.label} channel">
                      <span class="channel-led" data-led="${ch.id}"></span>
                      <span>${ch.label}</span>
                    </button>
                  `,
                ).join("")}
              </div>

              <div class="fx-controls">
                <button class="fx-toggle" type="button" data-el="crunchBtn" title="Toggle 8-bit bitcrush / overdrive">CRUNCH</button>
                <button class="fx-toggle active" type="button" data-el="echoBtn" title="Toggle stereo feedback delay">ECHO</button>
                <label class="control-group" title="Master lowpass filter cutoff">
                  <span>LPF</span>
                  <input type="range" min="600" max="18000" step="100" value="14500" data-el="filterSlider" style="width:82px;" aria-label="Lowpass filter frequency" />
                  <span data-el="filterValue" style="min-width:36px;">14.5k</span>
                </label>
              </div>
            </div>
          </section>

          <!-- Right: 9-Song Library -->
          <aside class="panel library-panel" aria-label="Track Library">
            <div class="library-header">
              <h2>Track Library</h2>
              <span class="library-count" data-el="libraryCount">9 / 9 tracks</span>
            </div>

            <div class="filter-tabs" role="tablist" aria-label="Filter by mood">
              <button class="filter-tab active" type="button" data-filter="all">All (9)</button>
              <button class="filter-tab" type="button" data-filter="happy">Happy (3)</button>
              <button class="filter-tab" type="button" data-filter="industrial">Indus. (3)</button>
              <button class="filter-tab" type="button" data-filter="dark">Dark (3)</button>
            </div>

            <div class="search-wrap">
              ${ICONS.search}
              <input class="search-input" type="search" placeholder="Search title, key, chord..." data-el="searchInput" aria-label="Search songs" />
            </div>

            <div class="track-list" data-el="trackList"></div>
          </aside>
        </main>

        <footer class="studio-footer">
          <div class="shortcuts">
            <span><kbd class="kbd">Space</kbd> Play</span>
            <span><kbd class="kbd">←</kbd><kbd class="kbd">→</kbd> Track</span>
            <span><kbd class="kbd">M</kbd> Mute</span>
            <span><kbd class="kbd">L</kbd> Loop</span>
            <span><kbd class="kbd">S</kbd> Shuffle</span>
            <span><kbd class="kbd">1–9</kbd> Song</span>
          </div>
          <div>
            DOM Music · Built with Web Audio API &amp; Biome.js ·
            <a class="footer-link" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">github.com/BanguDevClub/dommusic</a>
          </div>
        </footer>
      </div>
    `;

    const q = <T extends HTMLElement>(name: string): T => {
      const el = this.root.querySelector<T>(`[data-el="${name}"]`);
      if (!el) throw new Error(`Missing required element [data-el="${name}"]`);
      return el;
    };

    this.statusDot = q("statusDot");
    this.statusText = q("statusText");
    this.moodPill = q("moodPill");
    this.keyPill = q("keyPill");
    this.bpmPill = q("bpmPill");
    this.durPill = q("durPill");
    this.trackTitle = q("trackTitle");
    this.trackTagline = q("trackTagline");
    this.liveSectionBadge = q("liveSectionBadge");
    this.vizBarText = q("vizBarText");
    this.beatDots = this.root.querySelectorAll<HTMLElement>('[data-el="beatDots"] span');

    this.chordPrevSymbol = q("chordPrevSymbol");
    this.chordPrevRoman = q("chordPrevRoman");
    this.chordNowSymbol = q("chordNowSymbol");
    this.chordNowQuality = q("chordNowQuality");
    this.chordNowRoman = q("chordNowRoman");
    this.chordNotePills = q("chordNotePills");
    this.chordProgressFill = q("chordProgressFill");
    this.chordNextList = q("chordNextList");
    this.pianoKeys = q("pianoKeys");

    this.timelineTrack = q("timelineTrack");
    this.currentTimeEl = q("currentTime");
    this.totalTimeEl = q("totalTime");
    this.sectionJumps = q("sectionJumps");

    this.playBtn = q<HTMLButtonElement>("playBtn");
    this.shuffleBtn = q<HTMLButtonElement>("shuffleBtn");
    this.loopBtn = q<HTMLButtonElement>("loopBtn");
    this.muteBtn = q<HTMLButtonElement>("muteBtn");
    this.volumeSlider = q<HTMLInputElement>("volumeSlider");
    this.tempoButtons = this.root.querySelectorAll<HTMLButtonElement>("[data-tempo]");

    for (const ch of CHANNELS) {
      const btn = this.root.querySelector<HTMLButtonElement>(`[data-channel="${ch.id}"]`);
      const led = this.root.querySelector<HTMLElement>(`[data-led="${ch.id}"]`);
      if (btn) this.channelButtons.set(ch.id, btn);
      if (led) this.channelLeds.set(ch.id, led);
    }

    this.crunchBtn = q<HTMLButtonElement>("crunchBtn");
    this.echoBtn = q<HTMLButtonElement>("echoBtn");
    this.filterSlider = q<HTMLInputElement>("filterSlider");
    this.filterValueEl = q("filterValue");

    this.trackListEl = q("trackList");
    this.libraryCountEl = q("libraryCount");

    const canvas = q<HTMLCanvasElement>("vizCanvas");
    this.visualizer = new AudioVisualizer(canvas);

    this.renderPianoKeys();
  }

  private renderPianoKeys(): void {
    const whites = WHITE_NOTES.map(
      (semitone, idx) =>
        `<div class="piano-key white" data-semi="${semitone}">${WHITE_LABELS[idx] ?? ""}</div>`,
    ).join("");
    const blacks = BLACK_KEYS.map(
      (key) =>
        `<div class="piano-key black" data-semi="${key.semitone}" style="left:${key.leftPercent}%"></div>`,
    ).join("");
    this.pianoKeys.innerHTML = whites + blacks;
  }

  private bindEvents(): void {
    this.playBtn.addEventListener("click", () => {
      this.engine.togglePlay();
      this.refreshTransportButtons();
    });

    this.root.querySelector('[data-el="prevBtn"]')?.addEventListener("click", () => {
      this.stepTrack(-1);
    });

    this.root.querySelector('[data-el="nextBtn"]')?.addEventListener("click", () => {
      this.stepTrack(1);
    });

    this.shuffleBtn.addEventListener("click", () => {
      this.engine.toggleShuffle();
      this.refreshTransportButtons();
    });

    this.loopBtn.addEventListener("click", () => {
      this.engine.toggleLoop();
      this.refreshTransportButtons();
    });

    this.muteBtn.addEventListener("click", () => {
      this.engine.toggleMute();
      this.refreshTransportButtons();
    });

    this.volumeSlider.addEventListener("input", () => {
      this.engine.setVolume(Number.parseFloat(this.volumeSlider.value));
      this.refreshTransportButtons();
    });

    for (const btn of this.tempoButtons) {
      btn.addEventListener("click", () => {
        const rate = Number.parseFloat(btn.dataset.tempo ?? "1");
        this.engine.setTempoRate(rate);
        for (const b of this.tempoButtons) b.classList.toggle("active", b === btn);
      });
    }

    for (const [id, btn] of this.channelButtons.entries()) {
      btn.addEventListener("click", () => {
        this.engine.toggleChannelMute(id);
        this.refreshMixerButtons();
      });
    }

    this.crunchBtn.addEventListener("click", () => {
      this.engine.toggleCrunch();
      this.refreshMixerButtons();
    });

    this.echoBtn.addEventListener("click", () => {
      this.engine.toggleEcho();
      this.refreshMixerButtons();
    });

    this.filterSlider.addEventListener("input", () => {
      const hz = Number.parseFloat(this.filterSlider.value);
      this.engine.setFilterHz(hz);
      this.filterValueEl.textContent = `${(hz / 1000).toFixed(1)}k`;
    });

    this.timelineTrack.addEventListener("click", (event) => {
      const rect = this.timelineTrack.getBoundingClientRect();
      if (rect.width <= 0) return;
      const frac = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      this.engine.seekToFraction(frac);
    });

    // Visualizer modes
    const vizButtons = this.root.querySelectorAll<HTMLButtonElement>("[data-viz]");
    for (const btn of vizButtons) {
      btn.addEventListener("click", () => {
        const mode = (btn.dataset.viz ?? "spectrum") as VisualizerMode;
        this.visualizer?.setMode(mode);
        for (const b of vizButtons) b.classList.toggle("active", b === btn);
      });
    }

    // Mood filters
    const filterButtons = this.root.querySelectorAll<HTMLButtonElement>("[data-filter]");
    for (const btn of filterButtons) {
      btn.addEventListener("click", () => {
        this.activeMoodFilter = (btn.dataset.filter ?? "all") as Mood | "all";
        for (const b of filterButtons) b.classList.toggle("active", b === btn);
        this.renderLibrary();
      });
    }

    // Search
    const searchInput = this.root.querySelector<HTMLInputElement>('[data-el="searchInput"]');
    searchInput?.addEventListener("input", () => {
      this.searchQuery = searchInput.value.trim().toLowerCase();
      this.renderLibrary();
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", (event) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        this.engine.togglePlay();
        this.refreshTransportButtons();
      } else if (event.code === "ArrowRight") {
        event.preventDefault();
        this.stepTrack(1);
      } else if (event.code === "ArrowLeft") {
        event.preventDefault();
        this.stepTrack(-1);
      } else if (event.key.toLowerCase() === "m") {
        this.engine.toggleMute();
        this.refreshTransportButtons();
      } else if (event.key.toLowerCase() === "l") {
        this.engine.toggleLoop();
        this.refreshTransportButtons();
      } else if (event.key.toLowerCase() === "s") {
        this.engine.toggleShuffle();
        this.refreshTransportButtons();
      } else if (event.key >= "1" && event.key <= "9") {
        const idx = Number.parseInt(event.key, 10) - 1;
        const song = SONGS[idx];
        if (song) this.selectSong(song, true);
      }
    });
  }

  private handleTrackEnded(): void {
    this.stepTrack(1, true);
  }

  private stepTrack(delta: number, autoplay = false): void {
    const snap = this.engine.getSnapshot();
    const currentIdx = Math.max(
      0,
      SONGS.findIndex((s) => s.id === snap.songId),
    );
    let nextIdx = (currentIdx + delta + SONGS.length) % SONGS.length;
    if (snap.shuffle && SONGS.length > 1 && delta > 0) {
      let candidate = currentIdx;
      while (candidate === currentIdx) {
        candidate = Math.floor(Math.random() * SONGS.length);
      }
      nextIdx = candidate;
    }
    const nextSong = SONGS[nextIdx];
    if (nextSong) {
      this.selectSong(nextSong, autoplay || snap.isPlaying);
    }
  }

  private selectSong(song: Song, autoplay: boolean): void {
    this.engine.loadSong(song, autoplay);
    this.applyTheme(song);
    this.syncTrackUI(song);
    this.lastChordKey = "";
    this.lastSectionKey = "";
    this.renderLibrary();
  }

  private applyTheme(song: Song): void {
    const theme = MOOD_THEMES[song.mood];
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--accent", theme.primary);
    rootStyle.setProperty("--accent-2", theme.secondary);
    rootStyle.setProperty("--accent-3", theme.tertiary);
    rootStyle.setProperty("--accent-glow", theme.glow);
  }

  private syncTrackUI(song: Song): void {
    const theme = MOOD_THEMES[song.mood];
    this.moodPill.textContent = theme.label;
    this.moodPill.className = `mood-pill ${song.mood}`;
    this.keyPill.textContent = song.keySignature;
    this.bpmPill.textContent = `${song.bpm} BPM`;
    this.durPill.textContent = formatTime(song.durationSeconds);
    this.trackTitle.textContent = song.title;
    this.trackTagline.textContent = song.tagline;
    this.totalTimeEl.textContent = formatTime(song.durationSeconds);

    // Build section scrubber segments
    const segmentsHtml = song.sections
      .map((sec) => {
        const pct = (sec.durationBeats / song.totalBeats) * 100;
        const shortLabel = pct < 9 ? sec.label.slice(0, 1) : sec.label;
        return `<div class="timeline-segment" data-type="${sec.type}" title="${sec.label} (${sec.bars} bars)" style="width:${pct}%">${shortLabel}</div>`;
      })
      .join("");
    this.timelineTrack.innerHTML = `${segmentsHtml}<div class="timeline-progress-overlay" data-el="timelineProgress"></div>`;
    const overlay = this.timelineTrack.querySelector<HTMLElement>('[data-el="timelineProgress"]');
    if (overlay) this.timelineProgress = overlay;

    // Quick jump buttons for Verse / Chorus / Bridge / Drop
    this.sectionJumps.innerHTML = CORE_SECTIONS.map((type) => {
      const target = song.sections.find((s) => s.type === type);
      if (!target) return "";
      return `<button class="section-jump-btn" type="button" data-jump-beat="${target.startBeat}" data-jump-type="${type}">${type.toUpperCase()}</button>`;
    }).join("");

    const jumpButtons = this.sectionJumps.querySelectorAll<HTMLButtonElement>("[data-jump-beat]");
    for (const btn of jumpButtons) {
      btn.addEventListener("click", () => {
        const beat = Number.parseFloat(btn.dataset.jumpBeat ?? "0");
        this.engine.seekToBeat(beat);
        if (!this.engine.getSnapshot().isPlaying) {
          this.engine.play();
        }
      });
    }

    // Sync FX UI to track defaults
    const snap = this.engine.getSnapshot();
    this.filterSlider.value = String(snap.filterHz);
    this.filterValueEl.textContent = `${(snap.filterHz / 1000).toFixed(1)}k`;
    this.refreshMixerButtons();
    this.refreshTransportButtons();
  }

  private refreshTransportButtons(): void {
    const snap = this.engine.getSnapshot();
    this.playBtn.innerHTML = snap.isPlaying ? ICONS.pause : ICONS.play;
    this.playBtn.setAttribute("aria-label", snap.isPlaying ? "Pause" : "Play");
    this.shuffleBtn.classList.toggle("active", snap.shuffle);
    this.loopBtn.classList.toggle("active", snap.loop);
    this.muteBtn.innerHTML = snap.isMuted || snap.volume === 0 ? ICONS.mute : ICONS.volume;
    this.muteBtn.classList.toggle("active", snap.isMuted);
    this.statusDot.classList.toggle("live", snap.isPlaying);
    this.statusText.textContent = snap.isPlaying ? "LIVE SYNTH" : "PAUSED";
  }

  private refreshMixerButtons(): void {
    const snap = this.engine.getSnapshot();
    for (const [id, btn] of this.channelButtons.entries()) {
      btn.classList.toggle("muted", snap.channelMuted[id]);
    }
    this.crunchBtn.classList.toggle("active", snap.crunchEnabled);
    this.echoBtn.classList.toggle("active", snap.echoEnabled);
  }

  private getFilteredSongs(): readonly Song[] {
    return SONGS.filter((song) => {
      if (this.activeMoodFilter !== "all" && song.mood !== this.activeMoodFilter) {
        return false;
      }
      if (!this.searchQuery) return true;
      const chordStr = song.chords
        .slice(0, 12)
        .map((c) => c.symbol.toLowerCase())
        .join(" ");
      return (
        song.title.toLowerCase().includes(this.searchQuery) ||
        song.mood.toLowerCase().includes(this.searchQuery) ||
        song.keySignature.toLowerCase().includes(this.searchQuery) ||
        song.tagline.toLowerCase().includes(this.searchQuery) ||
        chordStr.includes(this.searchQuery)
      );
    });
  }

  private renderLibrary(): void {
    const songs = this.getFilteredSongs();
    const snap = this.engine.getSnapshot();
    this.libraryCountEl.textContent = `${songs.length} / ${SONGS.length} tracks`;

    if (songs.length === 0) {
      this.trackListEl.innerHTML = `<div class="empty-state">No tracks match your filter. Try clearing the search or choosing another mood.</div>`;
      return;
    }

    this.trackListEl.innerHTML = songs
      .map((song) => {
        const isActive = song.id === snap.songId;
        const isPlaying = isActive && snap.isPlaying;
        const previewChords = song.sections
          .find((s) => s.type === "verse")
          ?.chords.slice(0, 4)
          .map((c) => c.symbol)
          .join(" → ");
        const indexContent = isPlaying
          ? `<span class="eq-mini" aria-hidden="true"><span></span><span></span><span></span></span>`
          : String(song.index).padStart(2, "0");

        return `
          <button class="track-card ${song.mood}${isActive ? " active" : ""}" type="button" data-song-id="${song.id}">
            <div class="track-index">${indexContent}</div>
            <div class="track-card-body">
              <div class="track-card-title-row">
                <span class="track-card-title">${song.title}</span>
                <span class="track-card-mood ${song.mood}">${song.mood}</span>
              </div>
              <div class="track-card-sub">${song.keySignature} · ${song.bpm} BPM</div>
              <div class="track-card-chords">${previewChords ?? ""}</div>
            </div>
            <div class="track-card-right">
              <span class="track-duration">${formatTime(song.durationSeconds)}</span>
              <span class="track-struct-tag">V · C · B · D</span>
            </div>
          </button>
        `;
      })
      .join("");

    const cards = this.trackListEl.querySelectorAll<HTMLButtonElement>("[data-song-id]");
    for (const card of cards) {
      card.addEventListener("click", () => {
        const id = card.dataset.songId;
        const song = SONGS.find((s) => s.id === id);
        if (!song) return;
        if (song.id === this.engine.getSong().id) {
          this.engine.togglePlay();
        } else {
          this.selectSong(song, true);
        }
        this.refreshTransportButtons();
      });
    }
  }

  private updateChordStage(snap: PlaybackSnapshot): void {
    this.chordProgressFill.style.width = `${(snap.chordProgress * 100).toFixed(1)}%`;

    const key = `${snap.songId}:${snap.currentChord?.index ?? -1}`;
    if (key === this.lastChordKey) return;
    this.lastChordKey = key;

    if (snap.previousChord) {
      this.chordPrevSymbol.textContent = snap.previousChord.symbol;
      this.chordPrevRoman.textContent = snap.previousChord.roman;
    } else {
      this.chordPrevSymbol.textContent = "—";
      this.chordPrevRoman.textContent = "";
    }

    const current = snap.currentChord;
    if (current) {
      this.chordNowSymbol.textContent = current.symbol;
      this.chordNowQuality.textContent = current.quality;
      this.chordNowRoman.textContent = current.roman;
      this.chordNotePills.innerHTML = current.noteNames
        .map((n) => `<span class="note-pill">${n}</span>`)
        .join("");

      // Highlight mini piano keyboard
      const rootSemi = (((current.midiNotes[0] ?? 60) % 12) + 12) % 12;
      const activeSemis = new Set(current.midiNotes.map((m) => ((m % 12) + 12) % 12));
      const keyEls = this.pianoKeys.querySelectorAll<HTMLElement>("[data-semi]");
      for (const el of keyEls) {
        const semi = Number.parseInt(el.dataset.semi ?? "0", 10) % 12;
        const isActive = activeSemis.has(semi);
        el.classList.toggle("active", isActive);
        el.classList.toggle("root", isActive && semi === rootSemi);
      }
    }

    // Next chords queue
    if (snap.nextChords.length === 0) {
      this.chordNextList.innerHTML = `<div class="chord-next-card"><span class="chord-next-symbol">END</span><span class="chord-next-roman">Outro</span></div>`;
    } else {
      const currentType = current?.sectionType;
      this.chordNextList.innerHTML = snap.nextChords
        .slice(0, 4)
        .map((next, idx) => {
          const beatsAway = Math.max(1, Math.ceil(next.startBeat - snap.currentBeat));
          const sectionChanged = next.sectionType !== currentType;
          return `
            <div class="chord-next-card${idx === 0 ? " soon" : ""}">
              <span class="chord-next-symbol">${next.symbol}</span>
              <span class="chord-next-roman">${next.roman}</span>
              <span class="chord-next-meta">${idx === 0 ? `in ${beatsAway}b` : `+${beatsAway}b`}</span>
              ${sectionChanged ? `<span class="chord-next-sec">${next.sectionLabel}</span>` : ""}
            </div>
          `;
        })
        .join("");
    }
  }

  private startLoop(): void {
    const frame = (nowMs: number) => {
      const snap = this.engine.getSnapshot();
      const song = this.engine.getSong();
      const theme = MOOD_THEMES[song.mood];

      // Visualizer
      this.visualizer?.render(this.engine, snap, theme, nowMs);

      // Bar + Beat HUD
      const barNum = Math.floor(snap.currentBeat / song.beatsPerBar) + 1;
      this.vizBarText.textContent = `BAR ${String(Math.min(song.totalBars, barNum)).padStart(2, "0")}/${song.totalBars}`;
      this.beatDots.forEach((dot, idx) => {
        dot.classList.toggle("active", snap.isPlaying && idx === snap.beatInBar);
      });

      // Timeline scrubber
      const pct = snap.totalBeats > 0 ? (snap.currentBeat / snap.totalBeats) * 100 : 0;
      this.timelineProgress.style.width = `${Math.min(100, Math.max(0, pct))}%`;
      this.currentTimeEl.textContent = formatTime(snap.currentTime);

      // Active section badge & jump buttons
      const secKey = `${snap.songId}:${snap.currentSection?.id ?? ""}`;
      if (secKey !== this.lastSectionKey && snap.currentSection) {
        this.lastSectionKey = secKey;
        this.liveSectionBadge.textContent = snap.currentSection.label.toUpperCase();
        this.liveSectionBadge.dataset.section = snap.currentSection.type;
        const jumpBtns = this.sectionJumps.querySelectorAll<HTMLElement>("[data-jump-type]");
        for (const btn of jumpBtns) {
          btn.classList.toggle("active", btn.dataset.jumpType === snap.currentSection.type);
        }
      }

      // Live Chord Stage
      this.updateChordStage(snap);

      // Live Channel LED meters
      for (const [id, led] of this.channelLeds.entries()) {
        const level = snap.channelMuted[id] ? 0 : snap.channelLevels[id];
        if (level > 0.14) {
          led.style.background = theme.primary;
          led.style.boxShadow = `0 0 ${Math.round(level * 12)}px ${theme.primary}`;
        } else {
          led.style.background = "rgba(255, 255, 255, 0.18)";
          led.style.boxShadow = "none";
        }
      }

      // Keep tracklist play indicator synced
      const tpKey = `${snap.songId}:${snap.isPlaying ? 1 : 0}`;
      if (tpKey !== this.lastTrackPlayingKey) {
        this.lastTrackPlayingKey = tpKey;
        this.refreshTransportButtons();
        this.renderLibrary();
      }

      this.rafId = window.requestAnimationFrame(frame);
    };
    this.rafId = window.requestAnimationFrame(frame);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.visualizer?.dispose();
    this.engine.dispose();
  }
}

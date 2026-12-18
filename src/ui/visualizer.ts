import type { ChiptuneEngine } from "../audio/engine";
import type { MoodTheme, PlaybackSnapshot, VisualizerMode } from "../music/types";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hueSlot: 0 | 1 | 2;
}

export class AudioVisualizer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mode: VisualizerMode = "spectrum";
  private width = 640;
  private height = 220;
  private dpr = 1;
  private freqData = new Uint8Array(new ArrayBuffer(128));
  private timeData = new Uint8Array(new ArrayBuffer(256));
  private peakCaps: number[] = [];
  private particles: Particle[] = [];
  private lastSectionStamp = 0;
  private sectionFlash = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not initialize 2D canvas context for visualizer");
    }
    this.ctx = context;
    this.initParticles();
    this.handleResize();

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(canvas);
    }
  }

  public setMode(mode: VisualizerMode): void {
    this.mode = mode;
  }

  public getMode(): VisualizerMode {
    return this.mode;
  }

  private initParticles(): void {
    this.particles = [];
    for (let i = 0; i < 36; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.0014,
        vy: -0.0005 - Math.random() * 0.0016,
        size: 1.5 + Math.random() * 2.5,
        alpha: 0.25 + Math.random() * 0.55,
        hueSlot: (i % 3) as 0 | 1 | 2,
      });
    }
  }

  private handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.round(rect.width);
    this.height = Math.round(rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public render(
    engine: ChiptuneEngine,
    snapshot: PlaybackSnapshot,
    theme: MoodTheme,
    nowMs: number,
  ): void {
    const { ctx, width, height } = this;
    if (width <= 0 || height <= 0) return;

    const hasAudio = engine.getFrequencyData(this.freqData);
    engine.getTimeDomainData(this.timeData);

    // Detect section transitions for dramatic pulse flash
    if (snapshot.sectionChangedAt > this.lastSectionStamp) {
      this.lastSectionStamp = snapshot.sectionChangedAt;
      this.sectionFlash = snapshot.currentSection?.type === "drop" ? 1 : 0.6;
    }
    this.sectionFlash *= 0.91;

    // Background + subtle gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, "rgba(8, 11, 20, 0.98)");
    bgGrad.addColorStop(1, "rgba(13, 18, 32, 0.96)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Compute bass energy for beat-reactive glow
    let bassEnergy = 0;
    if (hasAudio) {
      for (let i = 0; i < 10; i++) {
        bassEnergy += (this.freqData[i] ?? 0) / 255;
      }
      bassEnergy /= 10;
    } else {
      bassEnergy = 0.08 + Math.sin(nowMs * 0.0022) * 0.04;
    }

    const energyBoost = (snapshot.currentSection?.energy ?? 0.5) * 0.45 + 0.55;
    const radialRadius =
      Math.max(width, height) * (0.36 + bassEnergy * 0.28 + snapshot.beatPulse * 0.08);
    const radial = ctx.createRadialGradient(
      width * 0.5,
      height * 0.56,
      10,
      width * 0.5,
      height * 0.56,
      radialRadius,
    );
    radial.addColorStop(0, this.hexToRgba(theme.primary, 0.16 + bassEnergy * 0.2 * energyBoost));
    radial.addColorStop(0.5, this.hexToRgba(theme.secondary, 0.07 + this.sectionFlash * 0.18));
    radial.addColorStop(1, "rgba(8, 11, 20, 0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, width, height);

    // Perspective synth grid floor
    this.drawGrid(ctx, width, height, theme, snapshot.isPlaying ? nowMs : nowMs * 0.15, bassEnergy);

    // Floating beat particles
    this.drawParticles(ctx, width, height, theme, bassEnergy, snapshot.isPlaying);

    // Active visualization mode
    if (this.mode === "spectrum") {
      this.drawSpectrum(ctx, width, height, theme, hasAudio, nowMs);
    } else if (this.mode === "scope") {
      this.drawScope(ctx, width, height, theme, hasAudio, nowMs);
    } else {
      this.drawMatrix(ctx, width, height, theme, hasAudio, nowMs);
    }

    // Section transition ring flash
    if (this.sectionFlash > 0.03) {
      ctx.strokeStyle = this.hexToRgba(
        snapshot.currentSection?.type === "drop" ? theme.secondary : theme.primary,
        this.sectionFlash * 0.55,
      );
      ctx.lineWidth = 2 + this.sectionFlash * 5;
      ctx.strokeRect(2, 2, width - 4, height - 4);
    }

    // Subtle CRT scanline texture
    ctx.fillStyle = "rgba(0, 0, 0, 0.12)";
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1);
    }
  }

  private drawGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: MoodTheme,
    nowMs: number,
    bassEnergy: number,
  ): void {
    const horizon = height * 0.58;
    ctx.save();
    ctx.strokeStyle = this.hexToRgba(theme.primary, 0.08 + bassEnergy * 0.08);
    ctx.lineWidth = 1;

    const scroll = (nowMs * 0.0005) % 1;
    for (let i = 0; i < 6; i++) {
      const t = (i + scroll) / 6;
      const y = horizon + t * t * (height - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const vanishX = width * 0.5;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(vanishX + i * (width * 0.05), horizon);
      ctx.lineTo(vanishX + i * (width * 0.18), height);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: MoodTheme,
    bassEnergy: number,
    isPlaying: boolean,
  ): void {
    const colors = [theme.primary, theme.secondary, theme.tertiary];
    const speedMult = isPlaying ? 1 + bassEnergy * 2.4 : 0.25;
    for (const p of this.particles) {
      p.x += p.vx * speedMult;
      p.y += p.vy * speedMult;
      if (p.y < -0.04) {
        p.y = 1.04;
        p.x = Math.random();
      }
      if (p.x < -0.04) p.x = 1.04;
      if (p.x > 1.04) p.x = -0.04;

      const color = colors[p.hueSlot] ?? theme.primary;
      const size = p.size * (1 + bassEnergy * 0.45);
      ctx.fillStyle = this.hexToRgba(color, p.alpha * (isPlaying ? 0.72 : 0.25));
      ctx.fillRect(p.x * width, p.y * height, size, size);
    }
  }

  private drawSpectrum(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: MoodTheme,
    hasAudio: boolean,
    nowMs: number,
  ): void {
    const barCount = Math.min(48, Math.max(24, Math.floor(width / 16)));
    const gap = 4;
    const totalGap = gap * (barCount - 1);
    const barWidth = Math.max(3, (width - 40 - totalGap) / barCount);
    const startX = (width - (barWidth * barCount + totalGap)) * 0.5;
    const baseline = height - 26;
    const maxBarHeight = height - 58;

    const grad = ctx.createLinearGradient(0, baseline, 0, 20);
    grad.addColorStop(0, theme.primary);
    grad.addColorStop(0.55, theme.secondary);
    grad.addColorStop(1, theme.tertiary);

    for (let i = 0; i < barCount; i++) {
      const bin = Math.min(this.freqData.length - 1, Math.floor((i / barCount) * 86));
      let norm = hasAudio ? (this.freqData[bin] ?? 0) / 255 : 0;
      if (!hasAudio) {
        norm = 0.08 + 0.06 * Math.sin(nowMs * 0.002 + i * 0.34);
      }
      const prevPeak = this.peakCaps[i] ?? 0;
      const peak = Math.max(norm, prevPeak - 0.015);
      this.peakCaps[i] = peak;

      const x = startX + i * (barWidth + gap);
      const h = Math.max(4, norm * maxBarHeight);
      ctx.fillStyle = grad;
      ctx.fillRect(x, baseline - h, barWidth, h);

      // Reflection
      ctx.fillStyle = this.hexToRgba(theme.primary, 0.16);
      ctx.fillRect(x, baseline + 2, barWidth, Math.min(18, h * 0.24));

      // Peak hold pixel
      ctx.fillStyle = "#f8fafc";
      const capY = baseline - Math.max(6, peak * maxBarHeight) - 3;
      ctx.fillRect(x, capY, barWidth, 2);
    }

    // Crisp waveform overlay ribbon
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = this.hexToRgba("#ffffff", hasAudio ? 0.65 : 0.22);
    ctx.lineWidth = 1.6;
    const slice = width / this.timeData.length;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = hasAudio
        ? (this.timeData[i] ?? 128) / 128 - 1
        : Math.sin(nowMs * 0.003 + i * 0.09) * 0.06;
      const x = i * slice;
      const y = height * 0.32 + v * (height * 0.22);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawScope(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: MoodTheme,
    hasAudio: boolean,
    nowMs: number,
  ): void {
    const midY = height * 0.5;
    const amp = height * 0.36;

    // Outer glow trace
    ctx.save();
    ctx.beginPath();
    ctx.lineWidth = 6;
    ctx.strokeStyle = this.hexToRgba(theme.primary, 0.28);
    const slice = width / this.timeData.length;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = hasAudio
        ? (this.timeData[i] ?? 128) / 128 - 1
        : Math.sin(nowMs * 0.004 + i * 0.1) * 0.18;
      const x = i * slice;
      const y = midY + v * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Sharp core trace
    ctx.beginPath();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = theme.primary;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = hasAudio
        ? (this.timeData[i] ?? 128) / 128 - 1
        : Math.sin(nowMs * 0.004 + i * 0.1) * 0.18;
      const x = i * slice;
      const y = midY + v * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Harmonic secondary wave
    ctx.beginPath();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = this.hexToRgba(theme.secondary, 0.72);
    for (let i = 0; i < this.timeData.length; i++) {
      const v = hasAudio
        ? (this.timeData[(i * 2) % this.timeData.length] ?? 128) / 128 - 1
        : Math.cos(nowMs * 0.003 + i * 0.14) * 0.11;
      const x = i * slice;
      const y = midY + v * amp * 0.65;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawMatrix(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: MoodTheme,
    hasAudio: boolean,
    nowMs: number,
  ): void {
    const cols = 20;
    const rows = 10;
    const padX = 24;
    const padY = 24;
    const gap = 5;
    const cellW = (width - padX * 2 - gap * (cols - 1)) / cols;
    const cellH = (height - padY * 2 - gap * (rows - 1)) / rows;

    for (let c = 0; c < cols; c++) {
      const bin = Math.floor((c / cols) * 72);
      const raw = hasAudio
        ? (this.freqData[bin] ?? 0) / 255
        : 0.18 + 0.14 * Math.sin(nowMs * 0.003 + c * 0.5);
      const activeRows = Math.max(1, Math.round(raw * rows));

      for (let r = 0; r < rows; r++) {
        const x = padX + c * (cellW + gap);
        const y = height - padY - (r + 1) * cellH - r * gap;
        const lit = r < activeRows;
        if (!lit) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
        } else if (r >= rows - 2) {
          ctx.fillStyle = theme.tertiary;
        } else if (r >= Math.floor(rows * 0.5)) {
          ctx.fillStyle = theme.secondary;
        } else {
          ctx.fillStyle = theme.primary;
        }
        ctx.fillRect(x, y, cellW, cellH);
      }
    }
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace("#", "");
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
      return `rgba(56, 242, 156, ${alpha})`;
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  public dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }
}

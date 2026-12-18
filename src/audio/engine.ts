import { getChordContext, getSectionAtBeat, midiToFrequency } from "../music/theory";
import type {
  ChannelId,
  DrumEvent,
  LeadWave,
  NoteEvent,
  PlaybackSnapshot,
  Song,
} from "../music/types";

const LOOKAHEAD_SECONDS = 0.14;
const SCHEDULER_INTERVAL_MS = 25;

function createPulseWave(ctx: AudioContext, dutyCycle: number): PeriodicWave {
  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * dutyCycle);
    imag[n] = 0;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 1.5;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Pseudo-LFSR 8-bit stepped noise for authentic chiptune percussion texture
  let lfsr = 0x7fff;
  const hold = 2;
  let current = 0;
  for (let i = 0; i < length; i++) {
    if (i % hold === 0) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
      current = lfsr & 1 ? 0.85 : -0.85;
    }
    data[i] = current;
  }
  return buffer;
}

function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 512;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  const k = Math.max(0, amount * 42);
  const steps = Math.max(4, Math.round(20 - amount * 14));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    let y = x;
    if (k > 0.1) {
      y = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
      // Mild bit-quantization sheen
      y = Math.round(y * steps) / steps;
    }
    curve[i] = Math.max(-1, Math.min(1, y));
  }
  return curve;
}

export class ChiptuneEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private crunchNode: WaveShaperNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayMix: GainNode | null = null;
  private channelGains: Record<ChannelId, GainNode> | null = null;

  private pulse25Wave: PeriodicWave | null = null;
  private pulse12Wave: PeriodicWave | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private song: Song;
  private isPlaying = false;
  private currentBeat = 0;
  private tempoRate = 1;
  private volume = 0.78;
  private isMuted = false;
  private loop = true;
  private shuffle = false;
  private crunchEnabled = false;
  private echoEnabled = true;
  private filterHz = 12000;

  private channelMuted: Record<ChannelId, boolean> = {
    lead: false,
    harmony: false,
    bass: false,
    drums: false,
  };
  private channelLevels: Record<ChannelId, number> = {
    lead: 0,
    harmony: 0,
    bass: 0,
    drums: 0,
  };

  private nextNoteIndex = 0;
  private nextDrumIndex = 0;
  private lastTickTime = 0;
  private schedulerId: number | null = null;
  private lastSectionId: string | null = null;
  private sectionChangedAt = 0;
  private beatPulse = 0;
  private lastWholeBeat = -1;

  private onTrackEnd?: () => void;

  constructor(initialSong: Song, onTrackEnd?: () => void) {
    this.song = initialSong;
    this.onTrackEnd = onTrackEnd;
    this.applySongDefaults(initialSong);
  }

  private applySongDefaults(song: Song): void {
    this.crunchEnabled = song.synth.defaultCrunch >= 0.45;
    this.echoEnabled = song.synth.defaultEcho >= 0.2;
    this.filterHz = song.synth.defaultFilterHz;
    this.syncAudioParams();
  }

  private ensureAudioContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const ctx = new AudioContext();
    this.ctx = ctx;

    this.pulse25Wave = createPulseWave(ctx, 0.25);
    this.pulse12Wave = createPulseWave(ctx, 0.125);
    this.noiseBuffer = createNoiseBuffer(ctx);

    const leadGain = ctx.createGain();
    const harmonyGain = ctx.createGain();
    const bassGain = ctx.createGain();
    const drumsGain = ctx.createGain();
    this.channelGains = {
      lead: leadGain,
      harmony: harmonyGain,
      bass: bassGain,
      drums: drumsGain,
    };

    const crunchNode = ctx.createWaveShaper();
    crunchNode.oversample = "2x";
    this.crunchNode = crunchNode;

    const filterNode = ctx.createBiquadFilter();
    filterNode.type = "lowpass";
    filterNode.Q.value = 1.25;
    this.filterNode = filterNode;

    const delayNode = ctx.createDelay(1.5);
    delayNode.delayTime.value = (60 / this.song.bpm) * 0.75;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.28;
    const delayMix = ctx.createGain();
    delayMix.gain.value = 0.18;
    this.delayNode = delayNode;
    this.delayFeedback = delayFeedback;
    this.delayMix = delayMix;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 16;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    this.masterGain = masterGain;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    this.analyser = analyser;

    // Routing: channels -> crunch -> filter -> compressor -> master -> analyser -> destination
    leadGain.connect(crunchNode);
    harmonyGain.connect(crunchNode);
    bassGain.connect(crunchNode);
    drumsGain.connect(crunchNode);

    crunchNode.connect(filterNode);
    filterNode.connect(compressor);

    // Parallel delay send (from lead/harmony vibe via filter output)
    filterNode.connect(delayNode);
    delayNode.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayNode.connect(delayMix);
    delayMix.connect(compressor);

    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.syncAudioParams();
    return ctx;
  }

  private syncAudioParams(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, now, 0.02);
    }
    if (this.filterNode) {
      this.filterNode.frequency.setTargetAtTime(this.filterHz, now, 0.03);
    }
    if (this.crunchNode) {
      const amount = this.crunchEnabled ? Math.max(0.55, this.song.synth.defaultCrunch) : 0;
      this.crunchNode.curve = createDistortionCurve(amount);
    }
    if (this.delayNode && this.delayMix && this.delayFeedback) {
      const beatSec = 60 / (this.song.bpm * this.tempoRate);
      this.delayNode.delayTime.setTargetAtTime(Math.min(1.2, beatSec * 0.75), now, 0.05);
      const activeMix = this.echoEnabled ? Math.max(0.16, this.song.synth.defaultEcho) : 0;
      this.delayMix.gain.setTargetAtTime(activeMix, now, 0.04);
      this.delayFeedback.gain.setTargetAtTime(this.echoEnabled ? 0.3 : 0, now, 0.04);
    }
    if (this.channelGains) {
      const ids: ChannelId[] = ["lead", "harmony", "bass", "drums"];
      for (const id of ids) {
        this.channelGains[id].gain.setTargetAtTime(this.channelMuted[id] ? 0 : 1, now, 0.015);
      }
    }
  }

  public getSong(): Song {
    return this.song;
  }

  public loadSong(song: Song, autoplay = false): void {
    const wasPlaying = this.isPlaying;
    this.stopScheduler();
    this.isPlaying = false;
    this.song = song;
    this.currentBeat = 0;
    this.lastSectionId = null;
    this.lastWholeBeat = -1;
    this.beatPulse = 0;
    this.channelLevels = { lead: 0, harmony: 0, bass: 0, drums: 0 };
    this.applySongDefaults(song);
    this.resetEventCursors(0);
    if (autoplay || wasPlaying) {
      this.play();
    }
  }

  public play(): void {
    if (this.isPlaying) return;
    const ctx = this.ensureAudioContext();
    if (this.currentBeat >= this.song.totalBeats - 0.05) {
      this.currentBeat = 0;
      this.resetEventCursors(0);
    }
    this.isPlaying = true;
    this.lastTickTime = ctx.currentTime;
    this.startScheduler();
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.stopScheduler();
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public seekToBeat(targetBeat: number): void {
    const clamped = Math.max(0, Math.min(targetBeat, this.song.totalBeats - 0.01));
    this.currentBeat = clamped;
    this.resetEventCursors(clamped);
    this.lastWholeBeat = Math.floor(clamped) - 1;
    const section = getSectionAtBeat(this.song, clamped);
    if (section && section.id !== this.lastSectionId) {
      this.lastSectionId = section.id;
      this.sectionChangedAt = performance.now();
    }
    if (this.ctx) {
      this.lastTickTime = this.ctx.currentTime;
    }
  }

  public seekToFraction(fraction: number): void {
    const clamped = Math.max(0, Math.min(1, fraction));
    this.seekToBeat(clamped * this.song.totalBeats);
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.volume > 0 && this.isMuted) this.isMuted = false;
    this.syncAudioParams();
  }

  public toggleMute(): void {
    this.isMuted = !this.isMuted;
    this.syncAudioParams();
  }

  public setTempoRate(rate: number): void {
    this.tempoRate = Math.max(0.75, Math.min(1.5, rate));
    this.syncAudioParams();
  }

  public toggleLoop(): void {
    this.loop = !this.loop;
  }

  public toggleShuffle(): void {
    this.shuffle = !this.shuffle;
  }

  public toggleChannelMute(channel: ChannelId): void {
    this.channelMuted[channel] = !this.channelMuted[channel];
    this.syncAudioParams();
  }

  public toggleCrunch(): void {
    this.crunchEnabled = !this.crunchEnabled;
    this.syncAudioParams();
  }

  public toggleEcho(): void {
    this.echoEnabled = !this.echoEnabled;
    this.syncAudioParams();
  }

  public setFilterHz(hz: number): void {
    this.filterHz = Math.max(450, Math.min(18000, hz));
    this.syncAudioParams();
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) {
      target.fill(0);
      return false;
    }
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) {
      target.fill(128);
      return false;
    }
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public getSnapshot(): PlaybackSnapshot {
    const effectiveBpm = this.song.bpm;
    const duration = this.song.durationSeconds;
    const currentTime = Math.min(duration, this.currentBeat * (60 / effectiveBpm));
    const currentSection = getSectionAtBeat(this.song, this.currentBeat);
    const chordCtx = getChordContext(this.song, this.currentBeat, 4);

    // Decay visual levels gently each frame
    this.channelLevels.lead *= 0.9;
    this.channelLevels.harmony *= 0.89;
    this.channelLevels.bass *= 0.88;
    this.channelLevels.drums *= 0.84;
    this.beatPulse *= 0.9;

    return {
      isPlaying: this.isPlaying,
      songId: this.song.id,
      currentTime,
      duration,
      currentBeat: this.currentBeat,
      totalBeats: this.song.totalBeats,
      currentSection,
      previousChord: chordCtx.previous,
      currentChord: chordCtx.current,
      nextChords: chordCtx.next,
      chordProgress: chordCtx.progress,
      beatInBar: Math.floor(this.currentBeat) % this.song.beatsPerBar,
      channelLevels: { ...this.channelLevels },
      channelMuted: { ...this.channelMuted },
      tempoRate: this.tempoRate,
      volume: this.volume,
      isMuted: this.isMuted,
      loop: this.loop,
      shuffle: this.shuffle,
      crunchEnabled: this.crunchEnabled,
      echoEnabled: this.echoEnabled,
      filterHz: this.filterHz,
      sectionChangedAt: this.sectionChangedAt,
      beatPulse: this.beatPulse,
    };
  }

  public dispose(): void {
    this.stopScheduler();
    this.isPlaying = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private resetEventCursors(beat: number): void {
    let n = 0;
    while (n < this.song.notes.length && (this.song.notes[n]?.startBeat ?? 0) < beat - 0.001) {
      n++;
    }
    this.nextNoteIndex = n;

    let d = 0;
    while (d < this.song.drums.length && (this.song.drums[d]?.startBeat ?? 0) < beat - 0.001) {
      d++;
    }
    this.nextDrumIndex = d;
  }

  private startScheduler(): void {
    if (this.schedulerId !== null) return;
    this.schedulerId = window.setInterval(() => this.tick(), SCHEDULER_INTERVAL_MS);
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.isPlaying) return;

    const now = ctx.currentTime;
    const elapsed = Math.max(0, Math.min(0.25, now - this.lastTickTime));
    this.lastTickTime = now;

    const beatsPerSec = (this.song.bpm * this.tempoRate) / 60;
    this.currentBeat += elapsed * beatsPerSec;

    const wholeBeat = Math.floor(this.currentBeat);
    if (wholeBeat !== this.lastWholeBeat) {
      this.lastWholeBeat = wholeBeat;
      this.beatPulse = wholeBeat % this.song.beatsPerBar === 0 ? 1 : 0.62;
    }

    const section = getSectionAtBeat(this.song, this.currentBeat);
    if (section && section.id !== this.lastSectionId) {
      this.lastSectionId = section.id;
      this.sectionChangedAt = performance.now();
    }

    const horizonBeat = this.currentBeat + LOOKAHEAD_SECONDS * beatsPerSec;

    // Schedule notes
    while (this.nextNoteIndex < this.song.notes.length) {
      const note = this.song.notes[this.nextNoteIndex];
      if (!note || note.startBeat > horizonBeat) break;
      const deltaBeats = note.startBeat - this.currentBeat;
      const when = Math.max(now, now + deltaBeats / beatsPerSec);
      const durSec = Math.max(0.03, note.durationBeats / beatsPerSec);
      this.scheduleNote(ctx, note, when, durSec);
      this.channelLevels[note.channel] = Math.min(
        1,
        Math.max(this.channelLevels[note.channel], 0.92),
      );
      this.nextNoteIndex++;
    }

    // Schedule drums
    while (this.nextDrumIndex < this.song.drums.length) {
      const drum = this.song.drums[this.nextDrumIndex];
      if (!drum || drum.startBeat > horizonBeat) break;
      const deltaBeats = drum.startBeat - this.currentBeat;
      const when = Math.max(now, now + deltaBeats / beatsPerSec);
      this.scheduleDrum(ctx, drum, when);
      this.channelLevels.drums = Math.min(
        1,
        Math.max(this.channelLevels.drums, drum.kind === "kick" ? 1 : 0.78),
      );
      this.nextDrumIndex++;
    }

    // End of song handling
    if (this.currentBeat >= this.song.totalBeats) {
      if (this.onTrackEnd && (this.shuffle || !this.loop)) {
        this.onTrackEnd();
      } else if (this.loop) {
        this.currentBeat = 0;
        this.resetEventCursors(0);
        this.lastWholeBeat = -1;
      } else {
        this.currentBeat = this.song.totalBeats;
        this.pause();
      }
    }
  }

  private applyWave(osc: OscillatorNode, wave: LeadWave): void {
    if (wave === "pulse25" && this.pulse25Wave) {
      osc.setPeriodicWave(this.pulse25Wave);
    } else if (wave === "pulse12" && this.pulse12Wave) {
      osc.setPeriodicWave(this.pulse12Wave);
    } else if (wave === "square" || wave === "sawtooth" || wave === "triangle") {
      osc.type = wave;
    } else {
      osc.type = "square";
    }
  }

  private scheduleNote(
    ctx: AudioContext,
    note: NoteEvent,
    when: number,
    durationSec: number,
  ): void {
    const targetGain = this.channelGains?.[note.channel];
    if (!targetGain) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const wave =
      note.wave ??
      (note.channel === "lead"
        ? this.song.synth.leadWave
        : note.channel === "harmony"
          ? this.song.synth.harmonyWave
          : this.song.synth.bassWave);

    this.applyWave(osc, wave);
    const freq = midiToFrequency(note.midi);
    osc.frequency.setValueAtTime(freq, when);
    if (note.slideToMidi !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        midiToFrequency(note.slideToMidi),
        when + durationSec,
      );
    }

    // Subtle chiptune vibrato on sustained lead notes
    let lfo: OscillatorNode | null = null;
    if (note.channel === "lead" && durationSec > 0.2 && this.song.synth.vibratoDepth > 0) {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = this.song.synth.vibratoRate;
      lfoGain.gain.value = this.song.synth.vibratoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start(when + 0.06);
      lfo.stop(when + durationSec + 0.03);
    }

    const scaleGain = note.channel === "lead" ? 0.16 : note.channel === "harmony" ? 0.095 : 0.24;
    const peak = Math.max(0.001, note.velocity * scaleGain);
    const attack = note.channel === "bass" ? 0.004 : 0.008;
    const release = Math.min(0.06, durationSec * 0.35);

    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peak, when + attack);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.62), when + durationSec * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(attack + 0.02, durationSec));

    osc.connect(env);
    env.connect(targetGain);

    osc.start(when);
    osc.stop(when + durationSec + release);
  }

  private scheduleDrum(ctx: AudioContext, drum: DrumEvent, when: number): void {
    const targetGain = this.channelGains?.drums;
    if (!targetGain || !this.noiseBuffer) return;

    const tint = this.song.synth.noiseTint;
    const vel = drum.velocity;

    switch (drum.kind) {
      case "kick": {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(165, when);
        osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);
        env.gain.setValueAtTime(0.42 * vel, when);
        env.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
        osc.connect(env);
        env.connect(targetGain);
        osc.start(when);
        osc.stop(when + 0.18);
        break;
      }
      case "snare": {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1800 * tint;
        filter.Q.value = 0.85;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.24 * vel, when);
        env.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
        src.connect(filter);
        filter.connect(env);
        env.connect(targetGain);
        src.start(when);
        src.stop(when + 0.15);

        const body = ctx.createOscillator();
        const bodyEnv = ctx.createGain();
        body.type = "square";
        body.frequency.setValueAtTime(210, when);
        body.frequency.exponentialRampToValueAtTime(95, when + 0.06);
        bodyEnv.gain.setValueAtTime(0.08 * vel, when);
        bodyEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
        body.connect(bodyEnv);
        bodyEnv.connect(targetGain);
        body.start(when);
        body.stop(when + 0.08);
        break;
      }
      case "hat":
      case "openHat": {
        const dur = drum.kind === "openHat" ? 0.14 : 0.045;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 6800 * tint;
        const env = ctx.createGain();
        env.gain.setValueAtTime((drum.kind === "openHat" ? 0.11 : 0.08) * vel, when);
        env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        src.connect(filter);
        filter.connect(env);
        env.connect(targetGain);
        src.start(when);
        src.stop(when + dur + 0.02);
        break;
      }
      case "clang": {
        // Metallic industrial clang using dissonant square pair
        const freqs = [392, 622];
        for (const f of freqs) {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(f * tint, when);
          osc.frequency.exponentialRampToValueAtTime(f * 0.72, when + 0.12);
          env.gain.setValueAtTime(0.065 * vel, when);
          env.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);
          osc.connect(env);
          env.connect(targetGain);
          osc.start(when);
          osc.stop(when + 0.15);
        }
        break;
      }
      case "crash": {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 3200;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.18 * vel, when);
        env.gain.exponentialRampToValueAtTime(0.0001, when + 0.65);
        src.connect(filter);
        filter.connect(env);
        env.connect(targetGain);
        src.start(when);
        src.stop(when + 0.7);
        break;
      }
    }
  }
}

import { beatsToSeconds, midiToFrequency, parseChord } from "./theory";
import type {
  ChordEvent,
  DrumEvent,
  LeadWave,
  Mood,
  NoteEvent,
  SectionType,
  Song,
  SongSection,
  SynthProfile,
} from "./types";

interface ChordSlot {
  symbol: string;
  roman: string;
  beats?: number; // default: beatsPerBar (4)
}

type BassStyle =
  "none" | "pulse" | "bounce" | "octave" | "gallop" | "grind" | "sync" | "sub" | "pedal";

type ArpStyle =
  "none" | "up" | "down" | "updown" | "sparkle" | "fast16" | "block" | "stutter" | "eerie";

type DrumStyle =
  | "none"
  | "sparse"
  | "arcade"
  | "fourOnFloor"
  | "industrial"
  | "halftime"
  | "dropArcade"
  | "dropIndustrial"
  | "dropDark"
  | "outro";

interface SectionSpec {
  id: string;
  type: SectionType;
  label: string;
  energy: number;
  chords: readonly ChordSlot[];
  /**
   * 16-step pattern per bar referencing chord tone indices (0=root, 1=3rd, 2=5th, 3=7th/oct, 4=9th/oct+3rd, etc.)
   * `null` = rest, `"h"` = hold previous note.
   */
  melody: readonly (readonly (number | null | "h")[])[];
  melodyOctaveOffset?: number;
  melodyWave?: LeadWave;
  bassStyle: BassStyle;
  arpStyle: ArpStyle;
  drumStyle: DrumStyle;
  riserOnLastBars?: number;
  crashOnStart?: boolean;
  /** Shift lead velocity 0..1 */
  leadVelocity?: number;
  arpVelocity?: number;
  bassVelocity?: number;
  drumVelocity?: number;
}

interface SongBlueprint {
  id: string;
  index: number;
  title: string;
  mood: Mood;
  tagline: string;
  keySignature: string;
  bpm: number;
  beatsPerBar?: number;
  baseOctave?: number;
  synth: SynthProfile;
  sections: readonly SectionSpec[];
}

function getChordToneMidi(midiNotes: readonly number[], degree: number): number {
  const len = midiNotes.length;
  if (len === 0) return 60;
  const wrapped = ((degree % len) + len) % len;
  const octaveShift = Math.floor(degree / len) * 12;
  const base = midiNotes[wrapped] ?? 60;
  return base + octaveShift;
}

function emitBass(
  notes: NoteEvent[],
  midiNotes: readonly number[],
  startBeat: number,
  durationBeats: number,
  style: BassStyle,
  velocity: number,
  wave: LeadWave,
): void {
  if (style === "none") return;
  const root = (midiNotes[0] ?? 48) - 24;
  const fifth = (midiNotes[2] ?? (midiNotes[0] ?? 48) + 7) - 24;
  const safeRoot = root < 28 ? root + 12 : root;
  const safeFifth = fifth < 28 ? fifth + 12 : fifth;

  const push = (offset: number, dur: number, midi: number, vel: number) => {
    if (offset >= durationBeats) return;
    const clipped = Math.min(dur, durationBeats - offset);
    if (clipped <= 0.01) return;
    notes.push({
      channel: "bass",
      midi,
      startBeat: startBeat + offset,
      durationBeats: clipped,
      velocity: vel,
      wave,
    });
  };

  switch (style) {
    case "sub":
      push(0, durationBeats * 0.94, safeRoot, velocity);
      break;
    case "pulse":
      for (let b = 0; b < durationBeats; b += 0.5) {
        push(b, 0.36, safeRoot, b % 1 === 0 ? velocity : velocity * 0.72);
      }
      break;
    case "bounce":
      for (let b = 0; b < durationBeats; b += 1) {
        push(b, 0.42, safeRoot, velocity);
        push(b + 0.5, 0.38, b % 2 === 1 ? safeFifth : safeRoot + 12, velocity * 0.76);
      }
      break;
    case "octave":
      for (let b = 0; b < durationBeats; b += 0.5) {
        const up = Math.round(b * 2) % 2 === 1;
        push(b, 0.36, up ? safeRoot + 12 : safeRoot, up ? velocity * 0.8 : velocity);
      }
      break;
    case "gallop":
      for (let b = 0; b < durationBeats; b += 1) {
        push(b, 0.22, safeRoot, velocity);
        push(b + 0.5, 0.2, safeRoot, velocity * 0.78);
        push(b + 0.75, 0.2, b % 2 === 1 ? safeFifth : safeRoot + 12, velocity * 0.85);
      }
      break;
    case "grind":
      for (let b = 0; b < durationBeats; b += 0.25) {
        const step = Math.round(b * 4) % 8;
        const accent = step === 0 || step === 3 || step === 6;
        push(
          b,
          accent ? 0.22 : 0.14,
          step === 6 ? safeRoot + 1 : safeRoot,
          accent ? velocity : velocity * 0.52,
        );
      }
      break;
    case "sync":
      for (let b = 0; b < durationBeats; b += 4) {
        push(b, 0.45, safeRoot, velocity);
        push(b + 0.75, 0.35, safeRoot, velocity * 0.85);
        push(b + 1.5, 0.45, safeRoot + 12, velocity * 0.9);
        push(b + 2.25, 0.35, safeFifth, velocity * 0.8);
        push(b + 3, 0.45, safeRoot, velocity);
        push(b + 3.5, 0.4, safeRoot + 12, velocity * 0.85);
      }
      break;
    case "pedal":
      for (let b = 0; b < durationBeats; b += 1) {
        push(b, 0.78, safeRoot, velocity);
        if (b % 2 === 1) push(b + 0.5, 0.35, safeFifth, velocity * 0.65);
      }
      break;
  }
}

function emitArp(
  notes: NoteEvent[],
  midiNotes: readonly number[],
  startBeat: number,
  durationBeats: number,
  style: ArpStyle,
  velocity: number,
  wave: LeadWave,
): void {
  if (style === "none") return;
  const tones = [
    getChordToneMidi(midiNotes, 0),
    getChordToneMidi(midiNotes, 1),
    getChordToneMidi(midiNotes, 2),
    getChordToneMidi(midiNotes, 3),
  ];

  const push = (offset: number, dur: number, midi: number, vel: number) => {
    if (offset >= durationBeats) return;
    const clipped = Math.min(dur, durationBeats - offset);
    if (clipped <= 0.01) return;
    notes.push({
      channel: "harmony",
      midi,
      startBeat: startBeat + offset,
      durationBeats: clipped,
      velocity: vel,
      wave,
    });
  };

  switch (style) {
    case "block":
      for (const midi of midiNotes) {
        push(0, durationBeats * 0.9, midi - 12, velocity * 0.42);
      }
      break;
    case "up": {
      const step = 0.5;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        push(b, step * 0.78, tones[idx % tones.length] ?? 60, velocity);
        idx++;
      }
      break;
    }
    case "down": {
      const step = 0.5;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        const rev = (tones.length - 1 - (idx % tones.length)) % tones.length;
        push(b, step * 0.78, tones[rev] ?? 60, velocity);
        idx++;
      }
      break;
    }
    case "updown": {
      const seq = [0, 1, 2, 3, 2, 1];
      const step = 0.5;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        const toneIdx = seq[idx % seq.length] ?? 0;
        push(b, step * 0.76, tones[toneIdx] ?? 60, velocity);
        idx++;
      }
      break;
    }
    case "sparkle": {
      const seq = [0, 2, 1, 3, 2, 4, 3, 2];
      const step = 0.25;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        const toneIdx = seq[idx % seq.length] ?? 0;
        const midi = getChordToneMidi(midiNotes, toneIdx);
        push(b, step * 0.72, midi, velocity * (idx % 2 === 0 ? 1 : 0.72));
        idx++;
      }
      break;
    }
    case "fast16": {
      const seq = [0, 1, 2, 3, 4, 3, 2, 1];
      const step = 0.25;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        const toneIdx = seq[idx % seq.length] ?? 0;
        push(b, step * 0.68, getChordToneMidi(midiNotes, toneIdx), velocity);
        idx++;
      }
      break;
    }
    case "stutter": {
      const pattern = [1, 0, 1, 1, 0, 1, 0, 1];
      const step = 0.25;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        if (pattern[idx % pattern.length] === 1) {
          push(b, 0.16, tones[0] ?? 60, velocity * 0.72);
          push(b, 0.16, tones[2] ?? 67, velocity * 0.68);
        }
        idx++;
      }
      break;
    }
    case "eerie": {
      const seq = [0, 2, 3, 2, 1, 3];
      const step = 0.5;
      let idx = 0;
      for (let b = 0; b < durationBeats; b += step) {
        const toneIdx = seq[idx % seq.length] ?? 0;
        push(b, step * 1.1, (tones[toneIdx] ?? 60) - (idx % 3 === 0 ? 12 : 0), velocity * 0.85);
        idx++;
      }
      break;
    }
  }
}

function emitDrumsForBar(
  drums: DrumEvent[],
  barStartBeat: number,
  beatsPerBar: number,
  style: DrumStyle,
  velocity: number,
  barIndexInSection: number,
): void {
  if (style === "none") return;

  const hit = (kind: DrumEvent["kind"], offset: number, vel: number) => {
    if (offset >= beatsPerBar) return;
    drums.push({ kind, startBeat: barStartBeat + offset, velocity: vel });
  };

  switch (style) {
    case "sparse":
      hit("kick", 0, velocity * 0.85);
      hit("hat", 1, velocity * 0.45);
      hit("hat", 2, velocity * 0.55);
      hit("hat", 3, velocity * 0.45);
      if (barIndexInSection % 2 === 1) hit("snare", 3, velocity * 0.65);
      break;
    case "arcade":
      hit("kick", 0, velocity);
      hit("kick", 2, velocity * 0.92);
      if (barIndexInSection % 2 === 1) hit("kick", 2.5, velocity * 0.75);
      hit("snare", 1, velocity * 0.9);
      hit("snare", 3, velocity * 0.92);
      for (let h = 0; h < beatsPerBar; h += 0.5) {
        hit(h % 1 === 0.5 ? "openHat" : "hat", h, h % 1 === 0.5 ? velocity * 0.46 : velocity * 0.4);
      }
      break;
    case "fourOnFloor":
      for (let b = 0; b < beatsPerBar; b += 1) {
        hit("kick", b, velocity);
        hit("openHat", b + 0.5, velocity * 0.55);
      }
      hit("snare", 1, velocity * 0.9);
      hit("snare", 3, velocity * 0.9);
      break;
    case "industrial":
      hit("kick", 0, velocity);
      hit("kick", 0.75, velocity * 0.75);
      hit("kick", 2, velocity * 0.95);
      hit("kick", 2.75, velocity * 0.72);
      hit("snare", 1, velocity * 0.95);
      hit("clang", 1.5, velocity * 0.68);
      hit("snare", 3, velocity);
      hit("clang", 3.5, velocity * 0.78);
      for (let h = 0; h < beatsPerBar; h += 0.25) {
        if (Math.round(h * 4) % 2 === 0) {
          hit("hat", h, velocity * 0.42);
        }
      }
      break;
    case "halftime":
      hit("kick", 0, velocity * 0.95);
      if (barIndexInSection % 2 === 1) hit("kick", 1.5, velocity * 0.72);
      hit("snare", 2, velocity * 0.9);
      hit("hat", 0.5, velocity * 0.35);
      hit("hat", 1.5, velocity * 0.35);
      hit("hat", 2.5, velocity * 0.35);
      hit("hat", 3.5, velocity * 0.38);
      break;
    case "dropArcade":
      hit("kick", 0, velocity);
      hit("kick", 0.5, velocity * 0.68);
      hit("kick", 1.75, velocity * 0.75);
      hit("kick", 2, velocity);
      hit("kick", 3.5, velocity * 0.72);
      hit("snare", 1, velocity);
      hit("snare", 3, velocity);
      for (let h = 0; h < beatsPerBar; h += 0.25) {
        const idx = Math.round(h * 4);
        hit(idx % 4 === 2 ? "openHat" : "hat", h, velocity * (idx % 2 === 0 ? 0.5 : 0.32));
      }
      if (barIndexInSection % 4 === 3) {
        hit("snare", 3.5, velocity * 0.85);
        hit("snare", 3.75, velocity * 0.95);
      }
      break;
    case "dropIndustrial":
      for (let b = 0; b < beatsPerBar; b += 1) {
        hit("kick", b, velocity);
      }
      hit("kick", 2.5, velocity * 0.8);
      hit("snare", 1, velocity);
      hit("snare", 3, velocity);
      hit("clang", 0.5, velocity * 0.75);
      hit("clang", 2.5, velocity * 0.78);
      for (let h = 0; h < beatsPerBar; h += 0.25) {
        hit("hat", h, velocity * (Math.round(h * 4) % 2 === 0 ? 0.52 : 0.34));
      }
      if (barIndexInSection % 4 === 3) {
        hit("clang", 3.25, velocity * 0.88);
        hit("snare", 3.5, velocity * 0.95);
        hit("snare", 3.75, velocity);
      }
      break;
    case "dropDark":
      hit("kick", 0, velocity);
      hit("kick", 1.5, velocity * 0.82);
      hit("kick", 2, velocity * 0.95);
      hit("kick", 3.25, velocity * 0.76);
      hit("snare", 1, velocity * 0.95);
      hit("snare", 3, velocity);
      hit("clang", 2.75, velocity * 0.65);
      for (let h = 0; h < beatsPerBar; h += 0.5) {
        hit(h === 1.5 || h === 3.5 ? "openHat" : "hat", h, velocity * 0.45);
      }
      break;
    case "outro":
      hit("kick", 0, velocity * 0.78);
      hit("hat", 2, velocity * 0.38);
      if (barIndexInSection === 0) hit("crash", 0, velocity * 0.65);
      break;
  }
}

export function buildSong(blueprint: SongBlueprint): Song {
  const beatsPerBar = blueprint.beatsPerBar ?? 4;
  const baseOctave = blueprint.baseOctave ?? 4;
  const sections: SongSection[] = [];
  const allChords: ChordEvent[] = [];
  const notes: NoteEvent[] = [];
  const drums: DrumEvent[] = [];

  let cursorBeat = 0;
  let chordGlobalIndex = 0;

  for (const spec of blueprint.sections) {
    const sectionStart = cursorBeat;
    const sectionChords: ChordEvent[] = [];
    let sectionBeats = 0;
    const totalSectionBeats = spec.chords.reduce(
      (sum, slot) => sum + (slot.beats ?? beatsPerBar),
      0,
    );
    const totalSectionBars = totalSectionBeats / beatsPerBar;

    if (spec.crashOnStart) {
      drums.push({ kind: "crash", startBeat: sectionStart, velocity: 0.78 });
    }

    let barCounterInSection = 0;
    for (const slot of spec.chords) {
      const slotBeats = slot.beats ?? beatsPerBar;
      const def = parseChord(slot.symbol, baseOctave);
      const chordStart = cursorBeat;
      const barInSong = Math.floor(chordStart / beatsPerBar) + 1;
      const midiNotes = def.intervals.map((iv) => def.rootMidi + iv);
      const frequencies = midiNotes.map((m) => midiToFrequency(m));

      const chordEvent: ChordEvent = {
        index: chordGlobalIndex++,
        symbol: def.symbol,
        roman: slot.roman,
        quality: def.quality,
        noteNames: def.noteNames,
        midiNotes,
        frequencies,
        startBeat: chordStart,
        durationBeats: slotBeats,
        sectionType: spec.type,
        sectionLabel: spec.label,
        barInSong,
      };
      sectionChords.push(chordEvent);
      allChords.push(chordEvent);

      // Bass
      emitBass(
        notes,
        midiNotes,
        chordStart,
        slotBeats,
        spec.bassStyle,
        spec.bassVelocity ?? blueprint.synth.bassGain,
        blueprint.synth.bassWave,
      );

      // Arp / Harmony
      emitArp(
        notes,
        midiNotes,
        chordStart,
        slotBeats,
        spec.arpStyle,
        spec.arpVelocity ?? blueprint.synth.harmonyGain,
        blueprint.synth.harmonyWave,
      );

      // Melody (16-step per bar)
      const barsInSlot = Math.max(1, Math.round(slotBeats / beatsPerBar));
      for (let b = 0; b < barsInSlot; b++) {
        const barStart = chordStart + b * beatsPerBar;
        const pattern = spec.melody[(barCounterInSection + b) % spec.melody.length] ?? [];
        const stepDur = beatsPerBar / 16;
        const octaveOffset = (spec.melodyOctaveOffset ?? 0) * 12;
        const leadWave = spec.melodyWave ?? blueprint.synth.leadWave;
        const leadVel = spec.leadVelocity ?? blueprint.synth.leadGain;

        let activeStep: { midi: number; start: number; dur: number } | null = null;
        for (let stepIdx = 0; stepIdx < 16; stepIdx++) {
          const token = pattern[stepIdx] ?? null;
          if (token === "h") {
            if (activeStep) activeStep.dur += stepDur;
            continue;
          }
          if (activeStep) {
            notes.push({
              channel: "lead",
              midi: activeStep.midi,
              startBeat: activeStep.start,
              durationBeats: activeStep.dur * 0.88,
              velocity: leadVel,
              wave: leadWave,
            });
            activeStep = null;
          }
          if (typeof token === "number") {
            const midi = getChordToneMidi(midiNotes, token) + octaveOffset;
            activeStep = {
              midi,
              start: barStart + stepIdx * stepDur,
              dur: stepDur,
            };
          }
        }
        if (activeStep) {
          notes.push({
            channel: "lead",
            midi: activeStep.midi,
            startBeat: activeStep.start,
            durationBeats: activeStep.dur * 0.88,
            velocity: leadVel,
            wave: leadWave,
          });
        }

        // Drums for bar
        emitDrumsForBar(
          drums,
          barStart,
          beatsPerBar,
          spec.drumStyle,
          spec.drumVelocity ?? blueprint.synth.drumGain,
          barCounterInSection + b,
        );
      }

      barCounterInSection += barsInSlot;
      cursorBeat += slotBeats;
      sectionBeats += slotBeats;
    }

    // Optional snare build-up riser before high-energy drop
    if (spec.riserOnLastBars && spec.riserOnLastBars > 0) {
      const riserBeats = Math.min(spec.riserOnLastBars * beatsPerBar, totalSectionBeats);
      const riserStart = sectionStart + totalSectionBeats - riserBeats;
      for (let t = 0; t < riserBeats; t += 0.25) {
        const progress = t / riserBeats;
        const shouldHit = progress > 0.5 || Math.round(t * 4) % 2 === 0;
        if (shouldHit) {
          drums.push({
            kind: "snare",
            startBeat: riserStart + t,
            velocity: 0.28 + progress * 0.62,
          });
        }
      }
      drums.push({
        kind: "crash",
        startBeat: sectionStart + totalSectionBeats - 0.01,
        velocity: 0.55,
      });
    }

    sections.push({
      id: spec.id,
      type: spec.type,
      label: spec.label,
      startBeat: sectionStart,
      durationBeats: sectionBeats,
      bars: totalSectionBars,
      energy: spec.energy,
      chords: sectionChords,
    });
  }

  notes.sort((a, b) => a.startBeat - b.startBeat);
  drums.sort((a, b) => a.startBeat - b.startBeat);

  const totalBeats = cursorBeat;
  const totalBars = totalBeats / beatsPerBar;
  const durationSeconds = beatsToSeconds(totalBeats, blueprint.bpm);

  return {
    id: blueprint.id,
    index: blueprint.index,
    title: blueprint.title,
    mood: blueprint.mood,
    tagline: blueprint.tagline,
    keySignature: blueprint.keySignature,
    bpm: blueprint.bpm,
    beatsPerBar,
    totalBars,
    totalBeats,
    durationSeconds,
    synth: blueprint.synth,
    sections,
    chords: allChords,
    notes,
    drums,
  };
}

import type { ChordDefinition, ChordEvent, Song, SongSection } from "./types";

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

interface QualitySpec {
  label: string;
  intervals: readonly number[];
}

const CHORD_QUALITIES: Record<string, QualitySpec> = {
  "": { label: "Major", intervals: [0, 4, 7] },
  m: { label: "Minor", intervals: [0, 3, 7] },
  "7": { label: "Dominant 7th", intervals: [0, 4, 7, 10] },
  maj7: { label: "Major 7th", intervals: [0, 4, 7, 11] },
  m7: { label: "Minor 7th", intervals: [0, 3, 7, 10] },
  dim: { label: "Diminished", intervals: [0, 3, 6] },
  dim7: { label: "Diminished 7th", intervals: [0, 3, 6, 9] },
  m7b5: { label: "Half-Dim 7th", intervals: [0, 3, 6, 10] },
  aug: { label: "Augmented", intervals: [0, 4, 8] },
  sus2: { label: "Suspended 2nd", intervals: [0, 2, 7] },
  sus4: { label: "Suspended 4th", intervals: [0, 5, 7] },
  "5": { label: "Power Chord", intervals: [0, 7, 12] },
};

const CHORD_REGEX = /^([A-G][#b]?)(maj7|m7b5|dim7|sus2|sus4|dim|aug|m7|7|m|5)?$/;

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function midiToNoteName(midi: number, preferFlats = false): string {
  const index = ((midi % 12) + 12) % 12;
  const table = preferFlats ? FLAT_NAMES : SHARP_NAMES;
  return table[index] ?? "C";
}

export function parseChord(symbol: string, octave = 4): ChordDefinition {
  const trimmed = symbol.trim();
  const match = CHORD_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Unsupported chord symbol: "${symbol}"`);
  }
  const rootName = match[1] ?? "C";
  const qualityKey = match[2] ?? "";
  const rootSemitone = NOTE_TO_SEMITONE[rootName];
  if (rootSemitone === undefined) {
    throw new Error(`Unknown chord root: "${rootName}"`);
  }
  const spec = CHORD_QUALITIES[qualityKey];
  if (!spec) {
    throw new Error(`Unknown chord quality: "${qualityKey}"`);
  }

  const preferFlats = rootName.includes("b") || rootName === "F" || qualityKey === "m";
  const rootMidi = (octave + 1) * 12 + rootSemitone;
  const midiNotes = spec.intervals.map((interval) => rootMidi + interval);
  const noteNames = midiNotes.map((midi) => midiToNoteName(midi, preferFlats));
  const frequencies = midiNotes.map((midi) => midiToFrequency(midi));

  return {
    symbol: trimmed,
    rootMidi,
    quality: spec.label,
    intervals: spec.intervals,
    noteNames,
    frequencies,
  };
}

export function beatsToSeconds(beats: number, bpm: number): number {
  return beats * (60 / bpm);
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function getSectionAtBeat(song: Song, beat: number): SongSection | null {
  if (song.sections.length === 0) return null;
  const clamped = Math.max(0, Math.min(beat, Math.max(0, song.totalBeats - 0.0001)));
  for (const section of song.sections) {
    if (clamped >= section.startBeat && clamped < section.startBeat + section.durationBeats) {
      return section;
    }
  }
  return song.sections[song.sections.length - 1] ?? null;
}

function getChordIndexAtBeat(song: Song, beat: number): number {
  if (song.chords.length === 0) return -1;
  const clamped = Math.max(0, Math.min(beat, Math.max(0, song.totalBeats - 0.0001)));
  let low = 0;
  let high = song.chords.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const chord = song.chords[mid];
    if (!chord) break;
    if (clamped < chord.startBeat) {
      high = mid - 1;
    } else if (clamped >= chord.startBeat + chord.durationBeats) {
      low = mid + 1;
    } else {
      return mid;
    }
  }
  return song.chords.length - 1;
}

export function getChordContext(
  song: Song,
  beat: number,
  upcomingCount = 4,
): {
  previous: ChordEvent | null;
  current: ChordEvent | null;
  next: ChordEvent[];
  progress: number;
} {
  const idx = getChordIndexAtBeat(song, beat);
  if (idx < 0) {
    return { previous: null, current: null, next: [], progress: 0 };
  }
  const current = song.chords[idx] ?? null;
  const previous = idx > 0 ? (song.chords[idx - 1] ?? null) : null;
  const next: ChordEvent[] = [];
  for (let offset = 1; offset <= upcomingCount; offset++) {
    const upcoming = song.chords[idx + offset];
    if (upcoming) next.push(upcoming);
  }
  const progress =
    current && current.durationBeats > 0
      ? Math.max(0, Math.min(1, (beat - current.startBeat) / current.durationBeats))
      : 0;
  return { previous, current, next, progress };
}

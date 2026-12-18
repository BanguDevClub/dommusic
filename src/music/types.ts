export type Mood = "happy" | "industrial" | "dark";

export type SectionType = "intro" | "verse" | "chorus" | "bridge" | "drop" | "outro";

export type ChannelId = "lead" | "harmony" | "bass" | "drums";

export type VisualizerMode = "spectrum" | "scope" | "matrix";

export type LeadWave = "pulse25" | "pulse12" | "square" | "sawtooth" | "triangle";

export interface ChordDefinition {
  symbol: string;
  rootMidi: number;
  quality: string;
  intervals: readonly number[];
  noteNames: readonly string[];
  frequencies: readonly number[];
}

export interface ChordEvent {
  index: number;
  symbol: string;
  roman: string;
  quality: string;
  noteNames: readonly string[];
  midiNotes: readonly number[];
  frequencies: readonly number[];
  startBeat: number;
  durationBeats: number;
  sectionType: SectionType;
  sectionLabel: string;
  barInSong: number;
}

export type DrumKind = "kick" | "snare" | "hat" | "openHat" | "clang" | "crash";

export interface NoteEvent {
  channel: "lead" | "harmony" | "bass";
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number;
  wave?: LeadWave;
  slideToMidi?: number;
}

export interface DrumEvent {
  kind: DrumKind;
  startBeat: number;
  velocity: number;
}

export interface SongSection {
  id: string;
  type: SectionType;
  label: string;
  startBeat: number;
  durationBeats: number;
  bars: number;
  energy: number; // 0..1
  chords: readonly ChordEvent[];
}

export interface SynthProfile {
  leadWave: LeadWave;
  harmonyWave: LeadWave;
  bassWave: LeadWave;
  leadGain: number;
  harmonyGain: number;
  bassGain: number;
  drumGain: number;
  defaultCrunch: number; // 0..1
  defaultEcho: number; // 0..1
  defaultFilterHz: number; // 400..18000
  vibratoDepth: number; // cents
  vibratoRate: number; // Hz
  noiseTint: number; // filter multiplier for drums
}

export interface Song {
  id: string;
  index: number;
  title: string;
  mood: Mood;
  tagline: string;
  keySignature: string;
  bpm: number;
  beatsPerBar: number;
  totalBars: number;
  totalBeats: number;
  durationSeconds: number;
  synth: SynthProfile;
  sections: readonly SongSection[];
  chords: readonly ChordEvent[];
  notes: readonly NoteEvent[];
  drums: readonly DrumEvent[];
}

export interface MoodTheme {
  id: Mood;
  label: string;
  description: string;
  primary: string;
  secondary: string;
  tertiary: string;
  glow: string;
}

export interface PlaybackSnapshot {
  isPlaying: boolean;
  songId: string;
  currentTime: number;
  duration: number;
  currentBeat: number;
  totalBeats: number;
  currentSection: SongSection | null;
  previousChord: ChordEvent | null;
  currentChord: ChordEvent | null;
  nextChords: readonly ChordEvent[];
  chordProgress: number; // 0..1 within current chord
  beatInBar: number; // 0..3
  channelLevels: Record<ChannelId, number>;
  channelMuted: Record<ChannelId, boolean>;
  tempoRate: number;
  volume: number;
  isMuted: boolean;
  loop: boolean;
  shuffle: boolean;
  crunchEnabled: boolean;
  echoEnabled: boolean;
  filterHz: number;
  sectionChangedAt: number;
  beatPulse: number;
}

import { describe, expect, it } from "vitest";
import { SONGS } from "../src/music/songs";
import {
  formatTime,
  getChordContext,
  getSectionAtBeat,
  midiToFrequency,
  parseChord,
} from "../src/music/theory";
import type { SectionType } from "../src/music/types";

const REQUIRED_SECTIONS: readonly SectionType[] = ["verse", "chorus", "bridge", "drop"];

describe("Music theory helpers", () => {
  it("converts MIDI A4 (69) to 440Hz", () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 6);
  });

  it("parses major, minor, dominant 7th, and suspended chords", () => {
    expect(parseChord("C").noteNames).toEqual(["C", "E", "G"]);
    expect(parseChord("Am").noteNames).toEqual(["A", "C", "E"]);
    expect(parseChord("G7").noteNames).toEqual(["G", "B", "D", "F"]);
    expect(parseChord("Dsus4").noteNames).toEqual(["D", "G", "A"]);
  });

  it("formats durations cleanly as m:ss", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(129.9)).toBe("2:09");
  });
});

describe("DOM Music 9-song catalog", () => {
  it("contains exactly 9 songs: 3 happy, 3 industrial, and 3 dark", () => {
    expect(SONGS).toHaveLength(9);
    expect(SONGS.filter((s) => s.mood === "happy")).toHaveLength(3);
    expect(SONGS.filter((s) => s.mood === "industrial")).toHaveLength(3);
    expect(SONGS.filter((s) => s.mood === "dark")).toHaveLength(3);
  });

  it("has unique IDs and indices 1..9", () => {
    const ids = new Set(SONGS.map((s) => s.id));
    expect(ids.size).toBe(9);
    expect(SONGS.map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  for (const song of SONGS) {
    describe(`${song.title} (${song.mood})`, () => {
      it("is at least 60 seconds long", () => {
        expect(song.durationSeconds).toBeGreaterThanOrEqual(60);
      });

      it("contains verse, chorus, bridge, and drop sections", () => {
        const presentTypes = new Set(song.sections.map((s) => s.type));
        for (const req of REQUIRED_SECTIONS) {
          expect(presentTypes.has(req)).toBe(true);
        }
      });

      it("has continuous chord timeline with no gaps and valid notes", () => {
        expect(song.chords.length).toBeGreaterThan(0);
        let expectedBeat = 0;
        for (const chord of song.chords) {
          expect(chord.startBeat).toBeCloseTo(expectedBeat, 5);
          expect(chord.durationBeats).toBeGreaterThan(0);
          expect(chord.noteNames.length).toBeGreaterThanOrEqual(3);
          expect(chord.frequencies.every((f) => Number.isFinite(f) && f > 20)).toBe(true);
          expectedBeat += chord.durationBeats;
        }
        expect(expectedBeat).toBeCloseTo(song.totalBeats, 5);
      });

      it("generates notes and drums across the song", () => {
        expect(song.notes.length).toBeGreaterThan(100);
        expect(song.drums.length).toBeGreaterThan(50);
      });

      it("resolves live current, previous, and upcoming chords", () => {
        const midBeat = song.totalBeats * 0.5;
        const section = getSectionAtBeat(song, midBeat);
        expect(section).not.toBeNull();

        const ctx = getChordContext(song, midBeat, 3);
        expect(ctx.current).not.toBeNull();
        expect(ctx.previous).not.toBeNull();
        expect(ctx.next.length).toBeGreaterThan(0);
        expect(ctx.progress).toBeGreaterThanOrEqual(0);
        expect(ctx.progress).toBeLessThanOrEqual(1);
      });
    });
  }
});

import type { Mood, MoodTheme, Song } from "../types";
import { darkSongs } from "./dark";
import { happySongs } from "./happy";
import { industrialSongs } from "./industrial";

export const MOOD_THEMES: Record<Mood, MoodTheme> = {
  happy: {
    id: "happy",
    label: "Happy",
    description: "Bright arcade major & Lydian chiptunes",
    primary: "#38f29c",
    secondary: "#4cc9f0",
    tertiary: "#ffd166",
    glow: "rgba(56, 242, 156, 0.28)",
  },
  industrial: {
    id: "industrial",
    label: "Industrial",
    description: "Metallic Phrygian riffs & factory crunch",
    primary: "#ff8c42",
    secondary: "#ff4757",
    tertiary: "#ffd166",
    glow: "rgba(255, 140, 66, 0.3)",
  },
  dark: {
    id: "dark",
    label: "Dark",
    description: "Haunting minor & cathedral pulse echoes",
    primary: "#a78bfa",
    secondary: "#e879f9",
    tertiary: "#22d3ee",
    glow: "rgba(167, 139, 250, 0.32)",
  },
};

export const SONGS: readonly Song[] = [...happySongs, ...industrialSongs, ...darkSongs];

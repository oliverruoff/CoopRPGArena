// Exact repeat lengths in seconds, excluding the short MP3 decode handles.
export const waveLoops: Record<string, number> = {
  lobby: 52.93, // Return while the last plucked string is still ringing.
  "score-blackglass": 1920000 / 32000,
  "score-breakline": 2223158 / 32000,
  "score-nightfall": 1302720 / 32000,
};

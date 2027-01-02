import { inNaxx, inSpire } from "./raid-campaign";
import { settings } from "./settings";

const campaign = inNaxx ? "naxx" : inSpire ? "spire" : "core";
const files = [
  { track: "voice", control: "voice" },
  { track: "score", control: "music" },
  { track: "effects", control: "effects" },
] as const;
const downloads = new Map<string, Promise<ArrayBuffer | null>>();

// Only fetch the current raid in its lobby. Keep compressed data for a second
// run, and release the larger decoded buffers with the scene.
export function preloadRaidCinematic() {
  return files.map(({track, control}) => {
    if (!settings.master || !settings[control]) return null;
    const cached = downloads.get(track);
    if (cached) return cached;
    const pending = fetch(`/audio/raids/${campaign}-${track}.mp3`)
      .then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
      .then(data => {
        if (!data) downloads.delete(track);
        return data;
      });
    downloads.set(track, pending);
    return pending;
  });
}

export function cinematicAudio(context: AudioContext | null) {
  const sources: {source: AudioBufferSourceNode; gain: GainNode; level: number}[] = [];
  let started = false, disposed = false, epoch = 0, pending = 0;
  const now = () => performance.now() / 1000;
  const elapsed = () => now() - epoch;
  const renderVolume = () => {
    for (const {source, gain, level} of sources) {
      gain.gain.setTargetAtTime(document.hidden ? 0 : level, source.context.currentTime, .02);
    }
  };
  const buffers: AudioBuffer[] = [];
  function play(i: number) {
    const buffer = buffers[i];
    if (!context || !buffer || disposed || !started || elapsed() >= buffer.duration) return;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(context.destination);
    const level = settings.master * settings[files[i].control] / 10000;
    sources.push({source, gain, level});
    gain.gain.value = document.hidden ? 0 : level;
    source.start(0, Math.max(0, elapsed()));
  }
  if (context && settings.master) {
    // Bound the decoded footprint even on 96 kHz output devices.
    const decoder = typeof OfflineAudioContext === "undefined" ? context : new OfflineAudioContext(2, 1, 32000);
    preloadRaidCinematic().forEach(async (download, i) => {
      if (!download) return;
      pending++;
      try {
        const data = await download;
        if (data && !disposed) {
          // A slow download can join a running picture at the correct offset.
          buffers[i] = await decoder.decodeAudioData(data.slice(0));
          play(i);
        }
      } catch {
        // Subtitles and the film still run when a codec is unavailable.
      } finally { pending--; }
    });
    document.addEventListener("visibilitychange", renderVolume);
  }
  return {
    get ready() { return !pending; },
    start() {
      epoch = now();
      started = true;
      files.forEach((_, i) => play(i));
    },
    elapsed,
    dispose() {
      disposed = true;
      document.removeEventListener("visibilitychange", renderVolume);
      for (const {source, gain} of sources) {
        const t = source.context.currentTime;
        gain.gain.setTargetAtTime(0, t, .012);
        source.stop(t + .06);
      }
    },
  };
}

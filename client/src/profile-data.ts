import { settings, useProfileSettings } from "./settings";

export type Preset = { name: string; build: string[]; abilitySlots: Record<string, number> };
type Builds = Record<string, Preset[]>;
export type ProfileData = { builds: Builds; settings: Partial<typeof settings> };
const prefix = "sunfall-pvp-builds-v1-";
let profileBuilds: Builds | undefined;

export function readPresets(classId: string): Preset[] {
  if (profileBuilds) return profileBuilds[classId] ?? [];
  try {
    const data = JSON.parse(localStorage.getItem(prefix + classId) || "[]");
    if (Array.isArray(data)) return data.filter(p =>
      typeof p?.name === "string" && p.name.trim() && p.name.length <= 32 &&
      Array.isArray(p.build) && p.build.every((c: unknown) => typeof c === "string") &&
      p.abilitySlots && typeof p.abilitySlots === "object" && !Array.isArray(p.abilitySlots));
  } catch { /* Missing or unusable storage should never block the lobby. */ }
  return [];
}

export function browserData(classes: Record<string, unknown>): ProfileData {
  const builds: Builds = {};
  for (const id of Object.keys(classes)) {
    const presets = readPresets(id);
    if (presets.length) builds[id] = presets;
  }
  return { builds, settings: { ...settings } };
}

// Keep the guest browser library intact when switching profiles on a shared device.
export function useProfile(data: ProfileData | null) {
  profileBuilds = data?.builds;
  useProfileSettings(data?.settings ?? null);
}

export function syncPreferences(send: (msg: Record<string, unknown>) => void) {
  if (profileBuilds) send({ type: "save_preferences", preferences: { builds: profileBuilds, settings } });
}

export function writePresets(classId: string, presets: Preset[], send: (msg: Record<string, unknown>) => void) {
  if (!profileBuilds) {
    localStorage.setItem(prefix + classId, JSON.stringify(presets));
    return;
  }
  profileBuilds[classId] = presets;
  syncPreferences(send);
}

// Renew both cookies when the browser returns. Browsers can cap persistent
// cookies at 400 days or evict them, so guest armor also has a local fallback.
function persistCookie(key: string, value: string) {
  try {
    document.cookie = key + "=" + encodeURIComponent(value) + "; Path=/; SameSite=Lax; Max-Age=" +
      (value ? 400 * 86400 : 0) + (location.protocol === "https:" ? "; Secure" : "");
  } catch { /* A blocked cookie should not prevent playing. */ }
}

export function rememberName(name: string) {
  persistCookie("sunfall-name", name);
}

export function savedName() {
  try {
    const value = document.cookie.match(/(?:^|;\s*)sunfall-name=([^;]+)/)?.[1];
    if (value) {
      const name = decodeURIComponent(value).trim().slice(0, 18);
      rememberName(name);
      return name;
    }
  } catch { /* Missing, malformed or blocked cookie. */ }
  return "";
}

// This anonymous key can only retrieve cosmetics. The private profile token
// stays out of cookies, and the server alone decides which sets were earned.
let guestArmorKey = "";
export function guestArmor() {
  const key = "sunfall-armor";
  try {
    guestArmorKey ||= document.cookie.match(/(?:^|;\s*)sunfall-armor=([a-f0-9]{48})(?:;|$)/)?.[1] ?? "";
  } catch { /* Try local storage. */ }
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[a-f0-9]{48}$/.test(saved)) guestArmorKey ||= saved;
  } catch { /* Cookies and storage can be disabled independently. */ }
  guestArmorKey ||= Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2, "0")).join("");
  try { localStorage.setItem(key, guestArmorKey); } catch { /* Session only. */ }
  persistCookie(key, guestArmorKey);
  return { type: "guest_armor", key: guestArmorKey };
}

/**
 * The two screens where people are chosen, the game's own components over a still of the hall, with a stand-in for the
 * game and for the realm: ?screen=create, or ?screen=list&n=0..6. Served by the dev server at /scripts/people/picker.html
 * and driven by scripts/people/picker.mjs, which also lends it cut-outs of the people. Not part of the build.
 */
import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/cinzel/latin-500.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-400-italic.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "../../src/styles.css";
import { Creator } from "../../src/App";
import { CAST, PEOPLE, personOf, type PersonId } from "../../src/game/cast";
import type { GameApi, Look } from "../../src/game/Game";
import { Realm, type CharacterJson, type Profile } from "../../src/net/realm";
import { Online } from "../../src/ui/Online";
import { IconDefs } from "../../src/ui/icons";

const q = new URLSearchParams(location.search);
const list = q.get("screen") === "list";

// ------------------------------------------------ the game: remembers what it was asked and shows it with pictures
type Shown = { who: PersonId | null; worn: boolean; yaw: number; zoom: number; free: [number, number, number, number]; look: Look | null };
let shown: Shown = { who: list ? null : "hallam", worn: false, yaw: 0, zoom: 0, free: [0, 0, 1, 1], look: null };
const told = new Set<() => void>();
const show = (p: Partial<Shown>) => {
  shown = { ...shown, ...p };
  for (const t of told) t();
};

/** Where the still puts each of them: feet and head as tall as the open part of the window allows, the chosen one in its middle. */
function placed(s: Shown) {
  const W = innerWidth, H = innerHeight, [l, t, r, b] = s.free, high = (b - t) * H, k = s.zoom * s.zoom * (3 - 2 * s.zoom);
  const px = Math.exp(Math.log((high * 0.86) / 798) * (1 - k) + Math.log((high * 0.52) / 115) * k), mid = 559 * (1 - k) + 228 * k;
  const at = s.who ? PEOPLE.indexOf(s.who) : 0;
  return PEOPLE.map((id, i) => {
    const front = id === s.who, size = px * (front ? 1 : 0.88);
    return { id, front, size, x: ((l + r) / 2) * W + (i - at) * 480 * px, y: ((t + b) / 2) * H + (front ? 0 : -14 * px) - (mid - 550) * px };
  });
}

const api = new Proxy(
  {
    preview: (look: Look) => show({ look, who: personOf(look) }),
    previewCharacter: (look: Look, items: unknown[]) => show({ look, who: personOf(look), worn: items.length > 1 }),
    spinPreview: (by: number) => show({ yaw: shown.yaw + by }),
    viewPreview: (zoom: number, free: Shown["free"]) => show({ zoom, free }),
    personAt: (x: number, y: number) => placed(shown).find((p) => Math.abs(x - p.x) < 130 * p.size && Math.abs(y - p.y) < 400 * p.size)?.id ?? null,
    toTitle: () => show({ who: null }),
  } as Partial<GameApi>,
  { get: (own, name) => own[name as keyof GameApi] ?? (() => {}) },
) as GameApi;

function Still() {
  const s = useSyncExternalStore((t) => (told.add(t), () => told.delete(t)), () => shown);
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#17131a url(/art/zone-keep.webp) 50% 40% / cover" }}>
      {s.who &&
        placed(s)
          .filter((p) => p.front || !list)
          .sort((a, b) => Number(a.front) - Number(b.front))
          .map((p) => (
            <img
              key={p.id}
              src={`/people-still/${p.id}${s.worn && (p.id === "hallam" || p.id === "isolde") ? "-worn" : ""}.webp`}
              onError={(e) => (e.currentTarget.style.visibility = "hidden")}
              style={{ position: "absolute", width: 560 * p.size, maxWidth: "none", left: p.x - 280 * p.size, top: p.y - 550 * p.size, filter: p.front ? "none" : "brightness(0.45)" }}
            />
          ))}
    </div>
  );
}

// ------------------------------------------------ the realm: six saved characters
const worn = (set: string) => ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_${set}_${s}`);
const saved = ([name, who, level, place, weapon, main, armour, look]: [string, PersonId, number, string | null, string, string, string[], Partial<Look>?]) =>
  ({
    id: name, name, look: { ...CAST[who], ...look }, level, place, weapon,
    items: [main, ...armour].map((def, i) => ({ uid: name + i, def, count: 1, equipped: true, mod: null })),
  }) as unknown as CharacterJson;
const people: CharacterJson[] = ([
  ["Orin", "hallam", 14, "Harrenvale", "Finlay's Longsword", "wpn_finlay_longsword", [...worn("gi"), "trk_hound_bell"]],
  ["Maud of Drear", "isolde", 9, "The Dark Mire", "Iron Sword", "wpn_iron_sword", worn("leather")],
  ["Tam", "corin", 1, null, "Flint Knife", "wpn_flint_knife", []],
  ["Aldwin the Unburnt", "aldric", 22, "The Black Keep", "Grave-iron Axe", "wpn_graveiron_axe", worn("steel")],
  ["Wulfric", "edric", 5, "The Hunting Grounds", "Ember Bow", "wpn_ember_bow", ["arm_leather_chest", "arm_leather_feet"]],
  ["WWWWWWWWWWWWWWWWWW", "hallam", 30, "The Citadel of the Grave King", "Grave King's Greatsword", "wpn_iron_sword", worn("gi")],
] as Parameters<typeof saved>[0][]).slice(0, Number(q.get("n") ?? 5)).map(saved);
let profile: Profile = { characters: people, worlds: [] };
const realm = {
  playerId: "still",
  backend: { kind: "still", backup: async () => new Blob([]), restore: async () => {} },
  profile: async () => profile,
  deleteCharacter: async (id: string) => (profile = { ...profile, characters: profile.characters.filter((c) => c.id !== id) }),
} as unknown as Realm;
Realm.openSolo = async () => realm;

Object.assign(window, { picker: () => shown });
createRoot(document.getElementById("root")!).render(
  <div className="vm-root">
    <Still />
    <IconDefs />
    {list ? (
      <Online api={api} solo back={() => {}} newCharacter={() => {}} />
    ) : (
      <Creator
        api={api}
        title="A new character"
        sub="The March has no classes. All five fight, level and wear armour alike."
        confirm="Create"
        error={q.get("error") ?? ""}
        back={() => {}}
        onConfirm={() => {}}
      />
    )}
  </div>,
);

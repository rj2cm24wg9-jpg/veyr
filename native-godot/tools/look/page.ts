/** The export page: the browser game's builders, asked for their shapes with no world round them. */
import * as THREE from "three";

export type Shape = { name: string; geo: THREE.BufferGeometry; /** second pair of numbers of every corner */ uv2: (i: number) => [number, number]; uv: (i: number) => [number, number] };
type Set_ = { shapes?: Shape[]; notes?: unknown; pictures?: Record<string, HTMLCanvasElement>; /** pictures as bare bytes, with an alpha a canvas would spoil, and how wide and high they are if they are not square */ raw?: Record<string, Uint8Array>; sizes?: Record<string, number[]>; /** answers for the tests */ golden?: unknown };

const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

const sets: Record<string, () => Promise<Set_>> = {
  trees: async () => (await import("./shapes.ts")).trees(),
  floor: async () => (await import("./shapes.ts")).floor(),
  beds: async () => (await import("./shapes.ts")).beds(),
  leaves: async () => (await import("./shapes.ts")).leaves(),
  village: async () => (await import("./village.ts")).village(),
  land: async () => (await import("./land.ts")).land(),
};

async function save(name: string, body: BodyInit) {
  const r = await fetch("/__save/" + name, { method: "POST", body });
  if (!r.ok) throw new Error("not saved: " + name);
}

async function run(id: string) {
  const { shapes = [], notes, pictures = {}, raw = {}, sizes = {}, golden } = await sets[id]();
  for (const [name, a] of Object.entries(raw)) await save(name + (sizes[name] ? `.${sizes[name].join("x")}` : "") + ".raw", a as BodyInit);
  for (const [name, c] of Object.entries(pictures)) await save(name + ".png", await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/png")));
  const parts: ArrayBufferView[] = [], table: unknown[] = [];
  let at = 0;
  const put = (a: ArrayBufferView): [number, number] => {
    const from = at;
    parts.push(a); at += a.byteLength;
    if (at % 4) { parts.push(new Uint8Array(4 - (at % 4))); at += 4 - (at % 4); }
    return [from, a.byteLength];
  };
  for (const { name, geo, uv, uv2 } of shapes) {
    const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), c = geo.getAttribute("color"), k = p.count;
    const position = new Float32Array(k * 3), normal = new Float32Array(k * 3), one = new Float32Array(k * 2), two = new Float32Array(k * 2), color = new Uint8Array(k * 4);
    for (let i = 0; i < k; i++) {
      position.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
      normal.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
      one.set(uv(i), i * 2);
      two.set(uv2(i), i * 2);
      color.set(c ? [byte(srgb(c.getX(i))), byte(srgb(c.getY(i))), byte(srgb(c.getZ(i))), 255] : [255, 255, 255, 255], i * 4);
    }
    const index = Uint32Array.from(geo.index ? geo.index.array : Array.from({ length: k }, (_, i) => i));
    table.push({ name, position: put(position), normal: put(normal), uv: put(one), uv2: put(two), color: put(color), index: put(index) });
  }
  if (parts.length) await save(id + ".bin", new Blob(parts as BlobPart[]));
  return { shapes: table, notes, golden };
}
Object.assign(window, { look: sets, run });

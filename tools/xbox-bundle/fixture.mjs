// Small packs for the tests.
import { createHash } from "node:crypto";

export const md5 = (d) => createHash("md5").update(d).digest();
/** A pack as Godot 4.8 writes it: head, the files, then the list of them. */
export function pack(files, spoil) {
  const head = Buffer.alloc(112), base = head.length;
  head.write("GDPC"); [4, 4, 8, 0, 2].forEach((v, i) => head.writeUInt32LE(v, 4 + i * 4));
  const bodies = [], list = [Buffer.alloc(4)];
  let off = 0;
  list[0].writeUInt32LE(Object.keys(files).length);
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text), path = Buffer.from(name.padEnd(Math.ceil(name.length / 4) * 4, "\0")), row = Buffer.alloc(4 + path.length + 36);
    row.writeUInt32LE(path.length); path.copy(row, 4);
    row.writeBigUInt64LE(BigInt(off), 4 + path.length); row.writeBigUInt64LE(BigInt(body.length), 12 + path.length); md5(body).copy(row, 20 + path.length);
    if (name === spoil) body[0] ^= 1;
    bodies.push(body); list.push(row); off += body.length;
  }
  head.writeBigUInt64LE(BigInt(base), 24); head.writeBigUInt64LE(BigInt(base + off), 32);
  return Buffer.concat([head, ...bodies, ...list]);
}
export const made = (source, ext) => `.godot/imported/${source.split("/").pop()}-${md5("res://" + source).toString("hex")}.${ext}`;

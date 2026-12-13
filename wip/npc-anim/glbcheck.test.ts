import { test } from "node:test";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
test("talk glb", async () => {
  const b = readFileSync("shared_npc_anim_talk.glb");
  const g: any = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "");
  let bones = 0, meshes = 0; g.scene.traverse((o: any) => { if (o.isBone) bones++; if (o.isMesh) meshes++; });
  console.log(`clips=${g.animations.map((c: any) => `${c.name}:${c.duration.toFixed(2)}s/${c.tracks.length}tr`).join(",")} bones=${bones} meshes=${meshes} sample=${g.animations[0].tracks[0].name}`);
});

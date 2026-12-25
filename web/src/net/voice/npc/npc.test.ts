import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { intent, reply, route, pushToTalk, type Line, type Scene } from "./dialogue.ts";
const rows: Line[] = JSON.parse(readFileSync(new URL("manifest.json", import.meta.url), "utf8"));
const row = rows.find(r => r.questState.endsWith(".offer"))!;
const source = { x: 0, y: 0, z: 0, zone: "over" };
const scene: Scene = { npc: row.npc, listener: {...source,rightX:1,rightZ:0}, source: {...source,x:6},
  choices: {quest: {id:row.id,questState:row.questState}} };

test("manifest covers all speakers and preserves exact authored captions", () => {
  assert.equal(new Set(rows.map(r => r.npc)).size, 41);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  for (const r of rows) {
    assert.ok(r.subtitle && r.subtitle === r.line);
    assert.equal(r.profile, r.npc);
    assert.match(r.clip, /^[a-f0-9]{20}$/);
  }
});
test("only exact unlocked state and actor, same zone, within audible 3D radius", () => {
  const cue = route(rows, scene, intent("Any work?"))!;
  assert.deepEqual([cue.pan, cue.gain, cue.subtitle], [1,0.5,row.line]);
  for (const patch of [{npc:"other"}, {source:{...source,zone:"mine"}}, {source:{...source,y:12}},
    {choices:{quest:{id:row.id,questState:"done"}}}])
    assert.equal(route(rows,{...scene,...patch},"quest"), null);
  assert.equal(intent("accept and buy"), "unknown");
  assert.equal(route(rows,scene,"trade"),null);
});
test("subtitle precedes playback and survives missing clip", async () => {
  const seen: string[] = [];
  assert.equal(await reply(rows,scene,"quest",s=>seen.push(s),async () => {
    seen.push("audio"); throw Error("missing");
  }), false);
  assert.deepEqual(seen,[row.name+" — "+row.line,"audio"]);
});
test("PTT disabled initially, local only, final once, cancel rejects late transcripts", () => {
  const results: string[] = [];
  let starts = 0;
  const fake = () => ({processLocally:true, lang:"",continuous:false,interimResults:false,
    start(){ starts++; }, abort(){}, stop(){}, onresult(_e: any){}, onend(){}, onerror(_e: any){} });
  let mic = fake();
  const p = pushToTalk(v=>results.push(v),()=>mic=fake());
  p.down(); assert.equal(starts,0);
  p.optIn(true); p.down(); p.down(); p.up();
  assert.equal(starts,1);
  const result = {results:[{isFinal:true,0:{transcript:"quest"}}]};
  mic.onresult(result); mic.onresult(result);
  p.down(); p.cancel(); mic.onresult(result);
  assert.deepEqual(results,["quest"]);
  p.down(); mic.onerror({error:"not-allowed"}); assert.equal(p.state(),"denied");
  const blocked = pushToTalk(()=>assert.fail(),()=>({...fake(),processLocally:false}));
  blocked.optIn(true); blocked.down(); assert.equal(blocked.state(),"unsupported");
});

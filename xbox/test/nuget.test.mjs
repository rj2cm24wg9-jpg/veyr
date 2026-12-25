import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { asked, compare, restored } from "../tools/nuget.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/^\uFEFF/, "");
const direct = asked(read("../Veyrmarch/Veyrmarch.csproj")), list = JSON.parse(read("../nuget.json"));

test("the list belongs to the versions the project asks for now", () => {
  for (const [n, v] of direct) assert.ok(list[`${n}/${v}`.toLowerCase()], `${n} ${v}: run node xbox/tools/nuget.mjs --update`);
  for (const [k, h] of Object.entries(list)) { assert.match(k, /^[a-z0-9.-]+\/[0-9][\w.-]*$/); assert.match(h, /^[A-Za-z0-9+/]{86}==$/, k); }
});
test("what NuGet restored passes when it is on the list, whatever the letters' case; projects are not packages", () => {
  const got = restored({ libraries: { "Microsoft.UI.Xaml/2.8.7": { type: "package", sha512: "a" }, "Mine/1.0.0": { type: "project" } } });
  assert.deepEqual(got, { "microsoft.ui.xaml/2.8.7": "a" });
  assert.deepEqual(compare(got, { "microsoft.ui.xaml/2.8.7": "a", "unused/1.0.0": "b" }, [["Microsoft.UI.Xaml", "2.8.7"]]), []);
});
test("other contents, an unlisted package, or nothing restored is refused", () => {
  const d = [["A", "1.0.0"]];
  assert.match(compare({ "a/1.0.0": "x" }, { "a/1.0.0": "y" }, d)[0], /other contents: a\/1\.0\.0/);
  assert.match(compare({ "a/1.0.0": "y", "b/2.0.0": "z" }, { "a/1.0.0": "y" }, d)[0], /not in nuget\.json: b\/2\.0\.0 z/);
  assert.match(compare(restored({}), { "a/1.0.0": "y" }, d)[0], /not restored: A 1\.0\.0/);
});
test("a version that can move is refused", () => {
  const ref = (v) => `<PackageReference Include="A"><Version>${v}</Version></PackageReference>`;
  for (const v of ["2.*", "[1.0,2.0)", "1.0-*"]) assert.throws(() => asked(ref(v)), /exact/);
  assert.throws(() => asked('<PackageReference Include="A" Version="1.0.0" />'), /not written/);
});

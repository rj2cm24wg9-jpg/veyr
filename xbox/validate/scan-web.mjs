// What a script asks of the browser, read from its syntax tree. The rule: every way of reaching `navigator` is either
// read for the name it takes, or reported as something that could not be checked. Nothing about it is passed over.
// Needs the TypeScript the game already installs (cd web && npm ci).
import { existsSync, readFileSync, statSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Names that mean the microphone wherever they appear: on navigator, on an alias, re-exported, or in a string. */
export const MICROPHONE = /^(mediaDevices|getUserMedia|webkitGetUserMedia|mozGetUserMedia|SpeechRecognition|webkitSpeechRecognition)$/;
/** Names that count on any object, not only on navigator. */
const ANYWHERE = /^(requestMIDIAccess|requestFullscreen|requestPointerLock|Notification)$/;

let compiler;
const typescript = () => (compiler ??= createRequire(new URL("../../web/package.json", import.meta.url))("typescript"));

const kind = (ts, path) => (/\.tsx$/.test(path) ? ts.ScriptKind.TSX : /\.[cm]?jsx?$/.test(path) ? ts.ScriptKind.JSX : ts.ScriptKind.TS);

const EXTENSIONS = [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".cjs", ".json"];
const isFile = (f) => existsSync(f) && statSync(f).isFile();
/** A path as a browser build would take it: as written, with an extension, or a folder's index. */
const asFile = (base) => [base, ...EXTENSIONS.map((e) => base + e), ...(base.endsWith(".js") ? [`${base.slice(0, -3)}.ts`, `${base.slice(0, -3)}.tsx`] : []), ...EXTENSIONS.map((e) => join(base, `index${e}`))].find(isFile);
/** package.json "exports", taking the branches a browser build takes, in the order written. */
const exported = (x) => {
  if (typeof x === "string") return x;
  if (Array.isArray(x)) return x.map(exported).find(Boolean);
  for (const [when, then] of Object.entries(x ?? {}))
    if (["browser", "import", "module", "production", "default", "require"].includes(when)) { const hit = exported(then); if (hit) return hit; }
};
function inPackage(spec, from, fallback) {
  const parts = spec.split("/"), name = parts.splice(0, spec.startsWith("@") ? 2 : 1).join("/"), rest = parts.join("/");
  let root;
  for (let dir = from; !root && dir !== dirname(dir); dir = dirname(dir)) if (existsSync(join(dir, "node_modules", name, "package.json"))) root = join(dir, "node_modules", name);
  if (!root && existsSync(join(fallback, name, "package.json"))) root = join(fallback, name);
  if (!root) return undefined;
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (pkg.exports !== undefined) {
    const key = rest ? `./${rest}` : ".";
    const map = typeof pkg.exports === "string" || Array.isArray(pkg.exports) || !Object.keys(pkg.exports)[0]?.startsWith(".") ? { ".": pkg.exports } : pkg.exports;
    let target = map[key] !== undefined ? exported(map[key]) : undefined;
    for (const [pattern, value] of Object.entries(map)) {
      const [head, tail] = pattern.split("*");
      if (target || tail === undefined || !key.startsWith(head) || !key.endsWith(tail)) continue;
      target = exported(value)?.replaceAll("*", key.slice(head.length, key.length - tail.length));
    }
    return target && asFile(join(root, target));
  }
  if (rest) return asFile(join(root, rest));
  return asFile(join(root, (typeof pkg.browser === "string" && pkg.browser) || pkg.module || pkg.main || "index.js"));
}

/** Follows what these files import.
 * @returns {{third: {path: string, pkg: string, text: string}[], own: string[], unfollowed: string[]}} npm scripts reached, the game's own files, and imports that could not be followed */
export function followImports(entries, fallback = fileURLToPath(new URL("../../web/node_modules", import.meta.url))) {
  const ts = typescript();
  const seen = new Set(), queue = entries.map((f) => resolve(f)), third = [], own = [], unfollowed = new Set();
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    const at = file.split(`${sep}node_modules${sep}`).pop().replaceAll(sep, "/");
    const npm = file.includes(`${sep}node_modules${sep}`);
    const pkg = npm ? at.split("/").slice(0, at.startsWith("@") ? 2 : 1).join("/") : "";
    if (npm) third.push({ path: at, pkg, text });
    else own.push(file);
    if (file.endsWith(".json")) continue;
    const take = (spec) => {
      const bare = !/^[./]/.test(spec), name = spec.replace(/[?#].*$/, "");
      if (bare && (name.startsWith("node:") || builtinModules.includes(name))) return;
      const hit = bare ? inPackage(name, dirname(file), fallback) : asFile(resolve(dirname(file), name));
      // the bundle is a production one; pictures, styles and models are not scripts
      if (hit && /\.([cm]?[jt]sx?)$/.test(hit) && !/\.development\.js$|\.d\.[cm]?ts$/.test(hit)) queue.push(hit);
      else if (!hit && !/\.(css|png|jpe?g|webp|svg|glb|gltf|mp3|ogg|wav|sql|woff2?|ktx2|bin|txt|wasm)$/i.test(name)) unfollowed.add(`${spec} (from ${pkg || at.split("/").pop()})`);
    };
    const visit = (node) => {
      if ((ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) || (ts.isExportDeclaration(node) && node.moduleSpecifier && !node.isTypeOnly)) take(node.moduleSpecifier.text);
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
        const a = node.arguments[0];
        if (a && ts.isStringLiteralLike(a)) take(a.text);
        else unfollowed.add(`an import with a computed name (in ${pkg || at.split("/").pop()})`);
      }
      // new URL("./x.worker.js", import.meta.url)
      if (ts.isNewExpression(node) && node.expression.getText(tree) === "URL" && node.arguments?.[1]?.getText(tree) === "import.meta.url" && ts.isStringLiteralLike(node.arguments[0])) take(node.arguments[0].text);
      ts.forEachChild(node, visit);
    };
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind(ts, file));
    visit(tree);
  }
  return { third: third.sort((a, b) => a.path.localeCompare(b.path)), own, unfollowed: [...unfollowed].sort() };
}

/** @returns {{uses: Map<string,string[]>, unchecked: string[]}} what is used (name -> the first place in each file), and what could not be read */
export function scanScripts(scripts) {
  const ts = typescript();
  const uses = new Map(), unchecked = [];
  for (const { path, text } of scripts) {
    const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind(ts, path));
    const at = (node) => `${path}:${tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1}`;
    const use = (name, node) => {
      const places = uses.get(name) ?? uses.set(name, []).get(name);
      if (!places.some((x) => x.startsWith(`${path}:`))) places.push(at(node));
    };
    const lost = (why, node) => unchecked.push(`${why} at ${at(node)}`);
    if (tree.parseDiagnostics?.length) unchecked.push(`${path} does not parse`);
    const literal = (n) => (n && (ts.isStringLiteralLike(n) || ts.isNumericLiteral(n)) ? n.text : undefined);
    const wrapper = (p) => ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isNonNullExpression(p) || ts.isTypeAssertionExpression(p) || ts.isSatisfiesExpression?.(p);
    /** Only asked about, never handed on. */
    const tested = (node, p) => ts.isTypeOfExpression(p) || ts.isExpressionStatement(p) || (ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.ExclamationToken) ||
      ((ts.isIfStatement(p) || ts.isConditionalExpression(p)) && (p.expression ?? p.condition) === node) ||
      (ts.isBinaryExpression(p) && ((p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && p.left === node) || /^[!=]==?$/.test(p.operatorToken.getText(tree))));

    /** `node` evaluates to navigator: what is taken from it? */
    const follow = (node) => {
      let n = node;
      while (n.parent && wrapper(n.parent)) n = n.parent;
      const p = n.parent;
      if (ts.isPropertyAccessExpression(p) && p.expression === n) return member(p.name.text, p);
      if (ts.isElementAccessExpression(p) && p.expression === n) {
        const name = literal(p.argumentExpression);
        return name === undefined ? lost("navigator[computed]", p) : member(name, p);
      }
      if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.InKeyword && p.right === n) {
        const name = literal(p.left);
        return name === undefined ? lost("computed `in navigator`", p) : use(name, p);
      }
      if (ts.isVariableDeclaration(p) && p.initializer === n && ts.isObjectBindingPattern(p.name)) {
        for (const e of p.name.elements) {
          const key = e.propertyName ?? e.name;
          if (e.dotDotDotToken || !(ts.isIdentifier(key) || ts.isStringLiteralLike(key))) lost("navigator destructured by rest or computed name", e);
          else {
            use(key.text, e);
            if (key.text === "clipboard") lost("navigator.clipboard taken apart", e);
          }
        }
        return;
      }
      if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression)) {
        const { expression: of, name } = p.expression;
        // navigator.x.bind(navigator): a method kept with its own object
        if (name.text === "bind" && p.arguments[0] === n && ts.isPropertyAccessExpression(of) && of.expression.getText(tree) === n.getText(tree)) return;
        if (of.getText(tree) === "Object" && name.text === "defineProperty" && p.arguments[0] === n && literal(p.arguments[1]) !== undefined) return use(literal(p.arguments[1]), p);
      }
      if (!tested(n, p)) lost("navigator handed on (alias, argument or re-export)", n);
    };
    const member = (name, access) => {
      if (name !== "clipboard") return use(name, access);
      let n = access;
      while (n.parent && wrapper(n.parent)) n = n.parent;
      const p = n.parent;
      if (ts.isPropertyAccessExpression(p) && p.expression === n) return use(`clipboard.${p.name.text}`, p);
      use("clipboard", access);
      if (!tested(n, p)) lost("navigator.clipboard handed on or computed", n);
    };

    /** The name of something being declared, not a use of it. */
    const declares = (p, node) => p.name === node || p.propertyName === node;
    const visit = (node) => {
      if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
      const word = ts.isIdentifier(node) || ts.isStringLiteralLike(node) ? node.text : undefined;
      if (word !== undefined && (MICROPHONE.test(word) || (ANYWHERE.test(word) && ts.isIdentifier(node)))) use(word, node);
      const p = node.parent;
      if (ts.isIdentifier(node) && node.text === "navigator") {
        if (ts.isPropertyAccessExpression(p) && p.name === node) follow(p);
        else if (ts.isBindingElement(p)) lost("navigator taken out of another object", p);
        else if (!(ts.isPropertySignature(p) || ts.isPropertyAssignment(p) && p.name === node)) follow(node);
      }
      if (ts.isElementAccessExpression(node)) {
        const name = literal(node.argumentExpression);
        if (name === "navigator") follow(node);
        let target = node.expression;
        while (wrapper(target)) target = target.expression;
        if (name === undefined && ts.isIdentifier(target) && /^(window|globalThis|self)$/.test(target.text)) lost(`${target.text}[computed]`, node);
      }
      if (ts.isIdentifier(node) && /^(eval|Function)$/.test(node.text)) {
        const member = ts.isPropertyAccessExpression(p) && p.name === node;
        const global = member && /^(window|globalThis|self)$/.test(p.expression.getText(tree));
        // Function.prototype, x instanceof Function and a property that happens to be called eval build nothing
        const asked = ts.isTypeOfExpression(p) || (ts.isBinaryExpression(p) && p.right === node && p.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword) ||
          (node.text === "Function" && ts.isPropertyAccessExpression(p) && p.expression === node && !/^(call|apply|bind)$/.test(p.name.text));
        if (global || (!member && !asked && !declares(p, node))) lost("code built from text", node);
      }
      if (ts.isCallExpression(node) && /(^|\.)set(Timeout|Interval)$/.test(node.expression.getText(tree)) && node.arguments[0] && (ts.isStringLiteralLike(node.arguments[0]) || ts.isTemplateExpression(node.arguments[0]))) lost("code built from text", node);
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  return { uses, unchecked };
}

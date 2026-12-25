// What a script asks of the browser, read from its syntax tree. The rule: every way of reaching `navigator` is either
// read for the name it takes, or reported as something that could not be checked. Nothing about it is passed over.
// Needs the TypeScript the game already installs (cd web && npm ci).
import { createRequire } from "node:module";

/** Names that mean the microphone wherever they appear: on navigator, on an alias, re-exported, or in a string. */
export const MICROPHONE = /^(mediaDevices|getUserMedia|webkitGetUserMedia|mozGetUserMedia|SpeechRecognition|webkitSpeechRecognition)$/;
/** Names that count on any object, not only on navigator. */
const ANYWHERE = /^(requestMIDIAccess|requestFullscreen|requestPointerLock|Notification)$/;

let compiler;
const typescript = () => (compiler ??= createRequire(new URL("../../web/package.json", import.meta.url))("typescript"));

/** @returns {{uses: Map<string,string[]>, unchecked: string[]}} what is used (name -> the first place in each file), and what could not be read */
export function scanScripts(scripts) {
  const ts = typescript();
  const uses = new Map(), unchecked = [];
  for (const { path, text } of scripts) {
    const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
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
      if ((ts.isCallExpression(node) || ts.isNewExpression(node)) && ts.isIdentifier(node.expression) && /^(eval|Function)$/.test(node.expression.text)) lost("code built from text", node);
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  return { uses, unchecked };
}

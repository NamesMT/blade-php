#!/usr/bin/env node
/**
 * Regression test for the Blade grammar.
 *
 * Tokenizes representative `.blade.php` snippets using the real VS Code HTML
 * and PHP grammars (vendored in test/fixtures) with the Blade grammar injected,
 * then asserts the expected scopes. This guards against regressions such as a
 * broken `<x-component>` rule or a directive being dropped from a keyword list.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fixtures = join(root, 'test', 'fixtures');

const { Registry, parseRawGrammar, INITIAL } = require('vscode-textmate');
const oniguruma = require('vscode-oniguruma');

const onigLib = oniguruma
  .loadWASM(readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')))
  .then(() => ({
    createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
    createOnigString: (str) => new oniguruma.OnigString(str),
  }));

const fixtureFor = {
  'text.html.basic': 'html.tmLanguage.json',
  'text.html.derivative': 'html-derivative.tmLanguage.json',
  'text.html.php': 'php-html.tmLanguage.json',
  'source.php': 'php.tmLanguage.json',
  'source.js': 'javascript.tmLanguage.json',
};

// Load the grammars this extension contributes, as declared in package.json.
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const contributed = pkg.contributes.grammars;

const registry = new Registry({
  onigLib,
  loadGrammar: async (scopeName) => {
    if (fixtureFor[scopeName]) {
      return parseRawGrammar(
        readFileSync(join(fixtures, fixtureFor[scopeName]), 'utf8'),
        fixtureFor[scopeName],
      );
    }
    const own = contributed.find((item) => item.scopeName === scopeName);
    if (own) return parseRawGrammar(readFileSync(join(root, own.path), 'utf8'), own.path);
    return null;
  },
  getInjections: (scopeName) =>
    contributed.filter((item) => item.injectTo?.includes(scopeName)).map((item) => item.scopeName),
});

const grammar = await registry.loadGrammar('text.html.php');

function tokenize(line) {
  return grammar.tokenizeLine(line, INITIAL).tokens;
}

// Tokenizes several lines, carrying state over; returns [text, scopes] pairs.
function tokenizeLines(lines) {
  let state = INITIAL;
  return lines.flatMap((line) => {
    const result = grammar.tokenizeLine(line, state);
    state = result.ruleStack;
    return result.tokens.map((t) => [line.slice(t.startIndex, t.endIndex), t.scopes]);
  });
}

const hasScope = (tokens, text, scope) =>
  tokens.some(([t, scopes]) => t === text && scopes.includes(scope));

// Returns the scope names of the token covering `needle`; `last` selects the
// last occurrence (useful for closing tags like `</x-alert>`).
function scopesFor(line, needle, last = false) {
  const at = (last ? line.lastIndexOf(needle) : line.indexOf(needle));
  assert.notEqual(at, -1, `"${needle}" not found in ${JSON.stringify(line)}`);
  for (const token of tokenize(line)) {
    if (token.startIndex <= at && token.endIndex >= at + needle.length) {
      return token.scopes;
    }
  }
  assert.fail(`no token covers "${needle}" in ${JSON.stringify(line)}`);
}

// Asserts `needle` carries `scope` (exact match against one token scope).
function assertScope(line, needle, scope, last = false) {
  const scopes = scopesFor(line, needle, last);
  assert.ok(
    scopes.includes(scope),
    `expected "${needle}" in ${JSON.stringify(line)} to have scope "${scope}", got [${scopes.join(', ')}]`,
  );
}

const cases = [
  // Plain HTML stays HTML.
  ['<div class="f">hi</div>', 'div', 'entity.name.tag.html'],
  // Custom elements that are not Blade stay HTML.
  ['<my-widget data-x="1">hi</my-widget>', 'my-widget', 'entity.name.tag.html'],
  // Blade components get the distinct blade scope (opening, closing, self-closing).
  ['<x-alert>hi</x-alert>', 'x-alert', 'entity.name.tag.blade'],
  ['<x-alert>hi</x-alert>', 'x-alert', 'entity.name.tag.blade', true],
  ['<x-alert type="danger" />', 'x-alert', 'entity.name.tag.blade'],
  // Named slots and namespaced components.
  ['<x-slot:title>Title</x-slot:title>', 'x-slot:title', 'entity.name.tag.blade'],
  ['<x-mail::message>hi</x-mail::message>', 'x-mail::message', 'entity.name.tag.blade'],
  ['<x-forms.input value="a" />', 'x-forms.input', 'entity.name.tag.blade'],
];

for (const [line, needle, scope, last] of cases) {
  assertScope(line, needle, scope, last);
}
console.log(`\u2713 ${cases.length} component tag cases`);

// Attributes on components are still parsed as HTML attributes.
{
  const scopes = scopesFor('<x-alert type="danger" />', 'type');
  assert.ok(
    scopes.some((s) => s.startsWith('entity.other.attribute-name')),
    `component attribute name lost HTML scope: [${scopes.join(', ')}]`,
  );
  assert.ok(
    scopes.some((s) => s.startsWith('meta.attribute')),
    `component attribute meta scope lost: [${scopes.join(', ')}]`,
  );
  console.log('\u2713 component attributes keep HTML highlighting');
}

// Directives and interpolation still work.
assertScope('@if($ok) yes @endif', '@if', 'keyword.control.blade');
assertScope('{{ $name }}', '{{', 'support.function.construct.begin.blade');
{
  const scopes = scopesFor('{{ $name }}', 'name');
  assert.ok(scopes.includes('source.php'), `echo content is not source.php: [${scopes.join(', ')}]`);
  console.log('\u2713 directives & interpolation');
}

// Alpine/Vue `@event` attributes are HTML, not Blade directives.
for (const [line, needle] of [
  ['<button @click="open = !open">go</button>', '@click'],
  ['<x-button @click="open = true">go</x-button>', '@click'],
  ['<input @keydown.escape.window="close()">', '@keydown.escape.window'],
  ['<div @modal:close-all="open = false">', '@modal:close-all'],
]) {
  assertScope(line, needle, 'entity.other.attribute-name.html');
  assert.ok(
    !tokenize(line).some((t) => t.scopes.some((s) => s.startsWith('invalid.'))),
    `invalid scope in ${JSON.stringify(line)}`,
  );
}
assertScope('<div @custom>', '@custom', 'entity.name.function.blade');
assertScope("<div @custom($a) @class(['x' => $b])>", '@custom', 'entity.name.function.blade');
assertScope("<div @custom($a) @class(['x' => $b])>", '@class', 'keyword.control.blade');
console.log('\u2713 Alpine event attributes');

assertScope("@session('status') ok @endsession", '@session', 'keyword.control.blade');
assertScope("@session('status') ok @endsession", 'status', 'string.quoted.single.php');
console.log('\u2713 @session arguments');

assertScope('@Acme::widget($x)', '@Acme::widget', 'entity.name.function.blade');
assertScope('@Acme::widget($x)', 'x', 'variable.other.php');
assertScope('@Acme::widget', '@Acme::widget', 'entity.name.function.blade');
console.log('\u2713 namespaced directives');

// Blade leaves @verbatim bodies alone, so only their HTML is highlighted.
{
  const tokens = tokenizeLines([
    '@verbatim',
    '<my-app title="{{ a }}">{{ b }} @if(c) <x-foo></my-app>',
    '<script>let d = 1;</script>',
    '@endverbatim',
    '{{ $after }}',
  ]);
  const body = tokens.slice(1, tokens.findIndex(([t]) => t === '@endverbatim'));
  assert.ok(hasScope(tokens, '@verbatim', 'keyword.control.blade'));
  assert.ok(hasScope(tokens, '@endverbatim', 'keyword.control.blade'));
  assert.ok(hasScope(body, 'my-app', 'entity.name.tag.html'));
  assert.ok(hasScope(body, 'let', 'storage.type.js'));
  assert.deepEqual(
    body.filter(([, scopes]) =>
      scopes.some((s) => s.endsWith('.blade') && s !== 'source.php.blade' && s !== 'meta.verbatim.blade')),
    [],
  );
  assert.ok(hasScope(tokens, '{{', 'support.function.construct.begin.blade'), 'Blade must resume after @endverbatim');
  assertScope('@@verbatim {{ $a }}', '{{', 'support.function.construct.begin.blade');
  console.log('\u2713 @verbatim');
}

// Blade is compiled inside <script> too.
{
  const tokens = tokenizeLines([
    '<script>',
    'const a = {{ $b }}; // note',
    "@if($c) go('{{ $d }}', @json($e)); @endif",
    'window.i = {{ $j }};',
    '@if($k) l() @endif',
    "import f from '@scope/pkg';",
    '/** @param {string} g */',
    'const h = 1;',
    '</script>',
    '<p>',
  ]);
  assert.ok(hasScope(tokens, '{{', 'support.function.construct.begin.blade'));
  assert.ok(hasScope(tokens, 'b', 'variable.other.php'));
  assert.ok(hasScope(tokens, 'd', 'variable.other.php'), 'echo inside a JS string');
  assert.ok(hasScope(tokens, 'j', 'variable.other.php'), 'echo after an assignment');
  assert.ok(hasScope(tokens, '@if', 'keyword.control.blade'));
  assert.ok(hasScope(tokens, '@json', 'keyword.control.blade'));
  assert.ok(hasScope(tokens, '@endif', 'keyword.control.blade'));
  // JavaScript around it stays JavaScript.
  assert.equal(tokens.filter(([t, scopes]) => t === 'const' && scopes.includes('storage.type.js')).length, 2);
  assert.ok(hasScope(tokens, '@scope/pkg', 'string.quoted.single.js'));
  assert.ok(!tokens.some(([t, scopes]) => t.includes('@param') && scopes.includes('entity.name.function.blade')));
  assert.ok(hasScope(tokens, 'p', 'entity.name.tag.html'), 'HTML must resume after </script>');

  const verbatim = tokenizeLines(['<script>', '@verbatim', 'let i = `{{ j }}`;', '@endverbatim', 'k = {{ $l }}', '</script>']);
  assert.ok(hasScope(verbatim, 'let', 'storage.type.js'));
  assert.equal(verbatim.filter(([t]) => t === '{{').length, 1);
  assert.ok(hasScope(verbatim, 'l', 'variable.other.php'));
  console.log('\u2713 Blade inside <script>');
}

// `blade` belongs to the official Laravel extension. Contributing a grammar for
// it replaces theirs (last extension by name wins) and removes HTML highlighting.
assert.ok(!contributed.some((item) => item.language === 'blade'), 'must not claim the "blade" language');
assert.ok(contributed.some((item) => item.language === 'blade-only'), 'Blade-only mode is missing');
console.log('\u2713 no grammar conflict with other Blade extensions');

console.log('\nAll grammar regression assertions passed.');

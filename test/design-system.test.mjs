import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import postcss from 'postcss';

const root = new URL('../src/', import.meta.url);
const files = readdirSync(root, { recursive: true }).filter((name) => /\.(css|jsx|js)$/.test(name));
const read = (name) => readFileSync(new URL(name, root), 'utf8');

test('Components consume the shared design system', () => {
  const tokens = new Set();
  const references = new Set();
  const problems = [];
  const literal = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(|\d(?:px|rem|em|vw|vh|dvh|ms|s)\b/i;
  for (const file of files) {
    const source = read(file);
    for (const [, name] of source.matchAll(/var\((--[\w-]+)/g)) references.add(name);
    if (!file.endsWith('.css')) {
      for (const line of source.split('\n')) {
        if (
          /(?:size|strokeWidth)=\{\d|['"]#[\da-f]{3,8}['"]|['"]-?[\d.]+(?:px|rem|em|vw|vh|dvh|ms|s)['"]/i.test(
            line,
          )
        )
          problems.push(file + ' ' + line.trim());
      }
      continue;
    }
    postcss.parse(source).walkDecls((d) => {
      if (d.prop.startsWith('--')) tokens.add(d.prop);
      if (file === 'design/tokens.css') return;
      if (
        literal.test(d.value) ||
        (/^(font-size|font-weight|font-family|letter-spacing|line-height|border-radius)$/.test(d.prop) &&
          !/^(var\(|inherit|normal|0$)/.test(d.value))
      )
        problems.push(file + ':' + d.source.start.line + ' ' + d.toString());
    });
  }
  for (const name of references) if (!tokens.has(name)) problems.push('undefined ' + name);
  assert.deepEqual(problems, []);
});

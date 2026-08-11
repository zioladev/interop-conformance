// Clean-room guard: the qualifier must import NOTHING from @selvage/*, the Refraktor extension, OR any
// other @zioladev package. Phase IV consumes the report CONTRACT as data — it validates an incoming
// `/2` report structurally — so it must not couple to the package that produced it. If this fails, the
// "qualify evaluates evidence, it does not depend on the engine" boundary has eroded.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
}

test('no source file imports from @selvage, Refraktor, or another @zioladev package', () => {
  const importSpecifier = /(?:\b(?:import|export)\b[^'"\n]*?\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;
  const offenders: string[] = [];
  for (const file of walk(srcDir)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(importSpecifier)) {
      const spec = m[1] ?? '';
      if (spec.includes('@selvage') || /refraktor/i.test(spec) || spec.startsWith('@zioladev/')) {
        offenders.push(`${file} -> ${spec}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `clean-room violation (forbidden import specifier): ${offenders.join(', ')}`);
});

test('package.json declares no runtime dependencies', () => {
  const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  assert.deepEqual(pkg.dependencies ?? {}, {}, 'the qualifier is dependency-free');
});

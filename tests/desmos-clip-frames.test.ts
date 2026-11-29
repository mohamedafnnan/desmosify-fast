import test from 'node:test';
import assert from 'node:assert/strict';
import { clipExpressions } from '../src/lib/desmos.ts';

// Frame i is two polylines whose x-coordinates are i*10 and i*10+5, so a frame can be identified from its points.
function frames(n: number): Float32Array[] {
  return Array.from({ length: n }, (_, i) => {
    const x = i * 10;
    return new Float32Array([x, 0, x, 50, x, 100, x, 150, NaN, NaN, x + 5, 0, x + 5, 60, x + 5, 120]);
  });
}

function parseList(line: string): number[] {
  const inner = line.slice(line.indexOf('\\left[') + '\\left['.length, line.lastIndexOf('\\right]'));
  return inner.split(',').map((v) => (v.trim() === '0/0' ? NaN : Number(v)));
}

/** Evaluate the first X value each slot would plot at slider position f, the way Desmos would. */
function plottedStarts(lines: string[], f: number): number[] {
  const lists = new Map<string, number[]>();
  for (const line of lines) {
    const m = line.match(/^([XY](?:_\{\d+\})?)=\\left\[/);
    if (m) lists.set(m[1], parseList(line));
  }
  const out: number[] = [];
  for (const line of lines) {
    if (!line.startsWith('\\left(\\left(1-t')) continue;
    const range = line.match(/\\left\\\{(\d+)\\le f\\le (\d+)\\right\\\}$/);
    if (range && (f < Number(range[1]) || f > Number(range[2]))) continue;
    const ref = line.match(/X(_\{\d+\})?\\left\[([^\]]*?)\\right\]/);
    assert.ok(ref, 'slot expression should reference an X list');
    const start = ref[2].split('...')[0];
    const m = start.match(/\\left\(f-(\d+)\\right\)\\cdot (\d+)\+(\d+)/);
    assert.ok(m, `cannot parse index expression: ${start}`);
    const index = (f - Number(m[1])) * Number(m[2]) + Number(m[3]); // Desmos lists are 1-based
    out.push(lists.get('X' + (ref[1] ?? ''))![index - 1]);
  }
  return out.filter((v) => !Number.isNaN(v));
}

for (const count of [12, 40, 41, 100, 130]) {
  test(`clip of ${count} frames plots the right picture at every slider position`, () => {
    const { lines } = clipExpressions(frames(count), { budget: 9000, maxSlots: 48 });
    const probes = new Set([1, 2, 20, 39, 40, 41, 42, 80, 81, 120, Math.floor(count / 2), count]);
    for (const f of probes) {
      if (f < 1 || f > count) continue;
      const got = plottedStarts(lines, f);
      const want = (f - 1) * 10;
      assert.ok(got.length > 0, `f=${f}: nothing plotted`);
      for (const v of got) assert.ok(Math.abs(v - want) < 0.6 || Math.abs(v - (want + 5)) < 0.6, `f=${f}: expected x near ${want}, got ${v}`);
    }
  });
}

import { frameExpressions } from '../src/lib/desmos.ts';

test('single-frame export draws open lines without polygon fill or closing edge', () => {
  const pts = new Float32Array([0, 0, 10, 0, 10, 10, NaN, NaN, 20, 20, 30, 30]);
  const lines = frameExpressions(pts);
  assert.ok(!lines.some((l) => l.includes('polygon')));
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^X_\{p\}=\\left\[0,10,10,0\/0,20,30\\right\]$/);
  assert.match(lines[2], /X_\{p\}\\left\[1\.\.\.5\\right\]/);
  assert.match(lines[2], /X_\{p\}\\left\[2\.\.\.6\\right\]/);
});

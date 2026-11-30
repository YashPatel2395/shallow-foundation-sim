import test from 'node:test';
import assert from 'node:assert/strict';
import { run, SOILS } from '../src/model.mjs';

test('every scenario conserves water and keeps saturation within physical bounds', () => {
  for (const soil of Object.keys(SOILS)) for (const drainage of ['open', 'closed']) {
    const result = run({ soil, drainage, rainRate: 55, rainHours: 2, initialSaturation: .32 });
    for (const frame of result.frames) {
      assert.ok(Math.abs(frame.error) < 1e-7, `${soil}/${drainage}: ${frame.error}`);
      assert.ok(frame.saturation.every(s => s >= 0 && s <= 1));
      assert.ok(frame.runoff >= 0 && frame.outflow >= 0);
    }
  }
});

test('zero rainfall adds no water and identical inputs reproduce the same run', () => {
  const config = { soil: 'loam', rainRate: 0, initialSaturation: .4 };
  const a = run(config), b = run(config);
  assert.equal(a.frames.at(-1).input, 0);
  assert.equal(a.frames.at(-1).runoff, 0);
  assert.deepEqual(a.frames, b.frames);
});

test('a heavy storm produces more runoff in clay than sand', () => {
  const config = { rainRate: 55, rainHours: 2, initialSaturation: .32 };
  const sand = run({ ...config, soil: 'sand' }).frames.at(-1);
  const clay = run({ ...config, soil: 'clay' }).frames.at(-1);
  assert.ok(clay.runoff > sand.runoff);
  assert.ok(sand.wetDepth > clay.wetDepth);
});

test('closed bottom boundary blocks bottom outflow', () => {
  const result = run({ soil: 'sand', rainRate: 55, rainHours: 3, drainage: 'closed' });
  assert.equal(result.frames.at(-1).outflow, 0);
});

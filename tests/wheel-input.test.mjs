import assert from 'node:assert/strict';
import test from 'node:test';
import {invertQuad, volumeWheelStep, wheelArc, wheelStep} from '../src/player/wheel-input.js';

const point = (x, y) => ({x, y});

test('将倾斜转盘的透视坐标映射回平面', () => {
  const project = (u, v) => {
    const w = 1 + .24 * u - .18 * v;
    return point((220 + 91 * u + 32 * v) / w, (130 - 26 * u + 102 * v) / w);
  };
  const invert = invertQuad([project(0, 0), project(1, 0), project(1, 1), project(0, 1)]);
  for (const [u, v] of [[0, 0], [1, 1], [.5, .5], [.23, .72], [.93, .09]]) {
    const projected = project(u, v);
    const local = invert(projected.x, projected.y);
    assert(Math.abs(local.x - (2 * u - 1)) < 1e-8);
    assert(Math.abs(local.y - (2 * v - 1)) < 1e-8);
  }
  assert.equal(invertQuad(Array(4).fill(point(0, 0))), null);
});

test('沿外圈顺、逆时针转动时保留方向，跨角度边界也不突跳', () => {
  assert(wheelArc(point(0, -.8), point(.45, -.65)) > .5);
  assert(wheelArc(point(.45, -.65), point(0, -.8)) < -.5);
  assert(Math.abs(wheelArc(point(-.8, .02), point(-.8, -.02)) - .05) < .001);
});

test('忽略靠近圆心、横穿圆心和滑出转盘的移动', () => {
  assert.equal(wheelArc(point(0, -.8), point(0, -.1)), null);
  assert.equal(wheelArc(point(0, -.8), point(0, .8)), null);
  assert.equal(wheelArc(point(0, -.8), point(1.2, -.4)), null);
  assert.equal(wheelArc(point(.7, 0), point(.7, 0)), 0);
});

test('音量可累计连续短滑，离开转盘时清除未满一步的转角', () => {
  const first = wheelStep(0, -.06, .1);
  assert.equal(first.steps, 0);
  const second = wheelStep(first.remainder, -.06, .1);
  assert.equal(second.steps, -1);
  assert(Math.abs(second.remainder - -.02) < 1e-9);
  assert.equal(wheelStep(second.remainder, .15, .1).steps, 1);
  assert.deepEqual(wheelStep(second.remainder, null, .1), {steps: 0, remainder: 0});
  assert.equal(wheelStep(0, -.18, .26).steps, 0);
});

test('连续调低音量时，小幅回划不会增加音量，也不会重复累计原路', () => {
  let turn = {remainder: 0};
  const deltas = [-.22, -.1, .10, -.12, .10, -.17, .1, -.18];
  const steps = deltas.map(delta => (turn = volumeWheelStep(turn, delta)).steps);
  assert.deepEqual(steps, [-4, -1, 0, -1, 0, -1, 0, -1]);
});

test('明显反向转动可增加音量，离开外圈不继承抖动', () => {
  const down = volumeWheelStep({remainder: 0}, -.22);
  const jitter = volumeWheelStep(down, .09);
  assert.equal(jitter.steps, 0);
  const up = volumeWheelStep(jitter, .13);
  assert.equal(up.direction, 1);
  assert.equal(up.steps, 1);
  const outside = volumeWheelStep(jitter, null);
  assert.equal(outside.reversal, 0);
  assert.equal(outside.remainder, 0);
  assert.equal(volumeWheelStep(outside, .09).steps, 0);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { step } from "../src/stage.js";

const box = (x, y, extra = {}) => ({ x, y, w: 50, h: 60, vx: 0, vy: 0, ...extra });
const run = (bodies, bounds, frames = 600) => {
  for (let i = 0; i < frames; i++) step(bodies, bounds);
  return bodies;
};
const overlap = (a, b) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;

test("a tile falls and comes to rest on the floor", () => {
  const [tile] = run([box(100, -200)], { w: 400, h: 300 });
  assert.ok(Math.abs(tile.y + tile.h - 300) < 0.01, "sits on the floor");
  assert.ok(Math.abs(tile.vy) < 0.01, "and stops bouncing");
});

test("walls keep a thrown tile inside the stage", () => {
  const [tile] = run([box(200, 100, { vx: 40 })], { w: 400, h: 300 }, 200);
  assert.ok(tile.x >= 0 && tile.x + tile.w <= 400);
});

test("tiles stack instead of passing through each other", () => {
  const bodies = run([box(100, 0), box(110, -150), box(95, -300)], { w: 400, h: 300 });
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) assert.ok(!overlap(bodies[i], bodies[j]), `tiles ${i} and ${j} don't overlap`);
});

test("a held tile stays where the pointer put it", () => {
  const held = box(150, 50, { held: true });
  run([held, box(150, -100)], { w: 400, h: 300 }, 120);
  assert.equal(held.x, 150);
  assert.equal(held.y, 50);
});

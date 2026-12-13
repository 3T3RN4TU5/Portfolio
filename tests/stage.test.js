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

test("tiles dropped in from far above keep their order instead of bunching at the ceiling", () => {
  // A short stage, like the hero on a phone: the drop-in starts well above the throw ceiling.
  const bounds = { w: 343, h: 210 };
  const tiles = [0, 1, 2].map((i) => box(20 + i * 110, -400 - i * 90));
  const toy = box(60, -700, { w: 30, h: 30 });
  step([...tiles, toy], bounds);
  tiles.forEach((tile, i) => assert.ok(tile.y < -390 - i * 90, `tile ${i} still starts from its own height`));
  run([...tiles, toy], bounds);
  tiles.forEach((tile, i) => {
    assert.ok(Math.abs(tile.x - (20 + i * 110)) < 0.5, `tile ${i} lands where it was dropped`);
    assert.ok(Math.abs(tile.y + tile.h - 210) < 0.5, `tile ${i} is on the floor`);
  });
});

test("a tile thrown upward is still caught by the ceiling", () => {
  const [tile] = [box(100, 0, { vy: -42 })];
  let highest = 0;
  for (let i = 0; i < 60; i++) {
    step([tile], { w: 400, h: 200 });
    highest = Math.min(highest, tile.y);
  }
  assert.ok(highest >= -300.5, `never higher than the ceiling (got ${highest.toFixed(1)})`);
});

test("on a slow frame a falling tile that sinks deep into another still lands on top of it", () => {
  const bounds = { w: 400, h: 300 };
  const letter = box(100, 240); // resting on the floor
  const toy = { x: 110, y: 180, w: 30, h: 30, vx: 0, vy: 40 };
  step([letter, toy], bounds, 2); // moves ~80px in one step, past the letter's middle
  run([letter, toy], bounds);
  assert.ok(Math.abs(letter.y + letter.h - 300) < 0.5, "the letter stays on the floor");
  assert.ok(toy.y + toy.h <= 240.5, "the toy ends up on top");
});

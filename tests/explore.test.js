import { test } from "node:test";
import assert from "node:assert/strict";
import { facing, nearestFacing, placeLandmarks, shortestAngle, terrain } from "../src/explore.js";
import { rotate } from "../src/globe.js";

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test("shortestAngle always takes the short way round", () => {
  assert.ok(close(shortestAngle(0, Math.PI / 2), Math.PI / 2));
  assert.ok(close(shortestAngle(0.1, Math.PI * 2 - 0.1), -0.2), "crossing zero goes backwards, not the long way");
  assert.ok(close(shortestAngle(10 * Math.PI, 10 * Math.PI + 0.3), 0.3), "whole turns are ignored");
  assert.ok(Math.abs(shortestAngle(1, -2)) <= Math.PI);
});

test("placeLandmarks spreads places on the sphere, clear of the poles", () => {
  const places = placeLandmarks(17);
  assert.equal(places.length, 17);
  for (const { lat, point } of places) {
    assert.ok(Math.abs(lat) <= (55 * Math.PI) / 180 + 1e-9);
    assert.ok(close(Math.hypot(...point), 1));
  }
  const keys = new Set(places.map(({ point }) => point.map((v) => v.toFixed(3)).join()));
  assert.equal(keys.size, 17, "no two places sit on top of each other");
});

test("neighbouring places are close, so 'next' is a short hop", () => {
  const places = placeLandmarks(17);
  for (let i = 1; i < places.length; i++) {
    const a = places[i - 1].point;
    const b = places[i].point;
    const angle = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    assert.ok(angle < 1.2, `stop ${i} is within reach of stop ${i - 1}`);
  }
});

test("facing turns a place to the front of the view", () => {
  for (const place of placeLandmarks(9)) {
    const { yaw, pitch } = facing(place);
    const [x, y, z] = rotate(place.point, yaw, pitch);
    assert.ok(close(x, 0, 1e-9) && close(y, 0, 1e-9) && close(z, 1, 1e-9));
  }
});

test("nearestFacing finds the place in front", () => {
  const places = placeLandmarks(12);
  const { yaw, pitch } = facing(places[7]);
  assert.equal(nearestFacing(places, yaw, pitch), 7);
});

test("terrain is repeatable and stays in range", () => {
  const p = [0.3, -0.5, 0.81];
  assert.equal(terrain(p), terrain(p));
  for (let i = 0; i < 200; i++) {
    const v = terrain([Math.sin(i), Math.cos(i * 1.3), Math.sin(i * 0.7)]);
    assert.ok(v >= -1 && v <= 1);
  }
});

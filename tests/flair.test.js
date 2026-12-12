import { test } from "node:test";
import assert from "node:assert/strict";
import { scrollProgress } from "../src/flair.js";

test("scrollProgress runs from 0 below the fold to 1 once the element has scrolled up", () => {
  const viewport = 1000;
  assert.equal(scrollProgress(950, 200, viewport), 0, "still below the start line");
  assert.equal(scrollProgress(-400, 200, viewport), 1, "past the end line");
  const middle = scrollProgress(400, 200, viewport);
  assert.ok(middle > 0 && middle < 1, "partway in between");
});

test("scrollProgress grows as the element moves up the screen", () => {
  const values = [800, 600, 400, 200, 0].map((top) => scrollProgress(top, 300, 900));
  for (let i = 1; i < values.length; i++) assert.ok(values[i] >= values[i - 1]);
});

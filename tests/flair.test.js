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

// A tiny stand-in for DOM elements: just enough for closest(), matches() and dataset.
function fakeElement({ tag = "div", cursor, attrs = {}, parent = null } = {}) {
  const node = {
    tag,
    parent,
    dataset: cursor === undefined ? {} : { cursor },
    matches(selector) {
      return selector.split(",").some((part) => {
        const s = part.trim();
        if (s === "[data-cursor]") return this.dataset.cursor !== undefined;
        if (s === "a[href]") return tag === "a" && "href" in attrs;
        if (s === "a[target='_blank']") return tag === "a" && attrs.target === "_blank";
        if (s === "button" || s === "summary") return tag === s;
        if (s === "[role='button']") return attrs.role === "button";
        return false;
      });
    },
    closest(selector) {
      for (let n = this; n; n = n.parent) if (n.matches(selector)) return n;
      return null;
    },
  };
  return node;
}

test("cursorLabel names what the pointer is over", async () => {
  const { cursorLabel } = await import("../src/flair.js");
  const stage = fakeElement({ cursor: "drag" });
  const tile = fakeElement({ parent: stage });
  const planet = fakeElement({ tag: "button", cursor: "explore", parent: stage });
  const card = fakeElement();
  const live = fakeElement({ tag: "a", attrs: { href: "x", target: "_blank" }, parent: card });
  const inPage = fakeElement({ tag: "a", attrs: { href: "#work" } });
  const button = fakeElement({ tag: "button" });

  assert.equal(cursorLabel(tile), "drag", "tiles inherit the stage's label");
  assert.equal(cursorLabel(planet), "explore", "the nearest label wins");
  assert.equal(cursorLabel(live), "open ↗", "new-tab links say they open");
  assert.equal(cursorLabel(inPage), "", "other links get the plain link ring");
  assert.equal(cursorLabel(button), "");
  assert.equal(cursorLabel(card), null, "plain content gets no label");
  assert.equal(cursorLabel(null), null);
});

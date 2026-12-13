// The showy bits: an intro curtain, a cursor that says what things do, marquee bands that react to scrolling,
// a sideways-scrolling project gallery, a statement that lights up word by word, and letters that jump.
// Everything here steps aside for `prefers-reduced-motion`.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Fraction (0–1) of the way `element` has travelled between two points in the viewport. */
export function scrollProgress(top, height, viewport, start = 0.85, end = 0.35) {
  const from = viewport * start;
  const to = viewport * end - height;
  return clamp((from - top) / (from - to), 0, 1);
}

/** Intro: a counter runs to 100, then the curtain splits. Resolves when the page is revealed. */
export function playIntro(intro, { reduceMotion }) {
  return new Promise((resolve) => {
    let seen = false;
    try {
      seen = sessionStorage.getItem("portfolio:intro") === "1";
      sessionStorage.setItem("portfolio:intro", "1");
    } catch {
      // Storage blocked: play it every time.
    }
    if (!intro || seen || reduceMotion.matches || location.hash === "#explore") {
      intro?.remove();
      return resolve();
    }
    const counter = intro.querySelector("[data-count-up]");
    const start = performance.now();
    const duration = 1100;
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      counter.textContent = String(Math.round(100 * (1 - (1 - t) ** 3))).padStart(3, "0");
      if (t < 1) return requestAnimationFrame(tick);
      intro.classList.add("done");
      setTimeout(resolve, 350);
      setTimeout(() => intro.remove(), 1100);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * What the cursor should say over `target`: null for nothing (a small dot), "" for a plain link ring, or a word.
 * The nearest interactive thing wins, so a link inside a draggable area still reads as a link.
 */
export function cursorLabel(target) {
  const hit = target?.closest?.("[data-cursor], a[href], button, summary, [role='button']");
  if (!hit) return null;
  if (hit.dataset?.cursor !== undefined) return hit.dataset.cursor;
  if (hit.matches?.("a[target='_blank']")) return "open ↗";
  return "";
}

/** A ring that trails the pointer and grows into a label over things marked `data-cursor`. Mouse only. */
export function setUpCursor({ finePointer, reduceMotion }) {
  const ring = document.createElement("div");
  ring.className = "cursor";
  ring.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  ring.append(label);
  document.body.append(ring);

  let x = 0;
  let y = 0;
  let cx = 0;
  let cy = 0;
  let placed = false;
  let frame = 0;
  const enabled = () => finePointer.matches && !reduceMotion.matches;

  function hide() {
    ring.classList.remove("on", "press");
    placed = false; // next time, appear under the pointer instead of flying in from where it left
  }

  /** A modal <dialog> sits in the top layer above everything, so the ring has to live inside it while it's open. */
  function home() {
    const parent = document.querySelector("dialog[open]") ?? document.body;
    if (ring.parentElement !== parent) parent.append(ring);
  }

  function update(target) {
    const heldTile = document.querySelector(".tile.held");
    const text = heldTile ? "throw!" : cursorLabel(target);
    ring.classList.toggle("big", Boolean(text));
    ring.classList.toggle("link", text === "");
    if (text) label.textContent = text;
  }

  function follow() {
    cx += (x - cx) * 0.25;
    cy += (y - cy) * 0.25;
    ring.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    // Stop the loop once it has caught up, rather than running every frame forever.
    frame = Math.abs(x - cx) + Math.abs(y - cy) > 0.2 ? requestAnimationFrame(follow) : 0;
  }

  addEventListener(
    "pointermove",
    (event) => {
      // Touch and pen moves (on hybrid laptops, say) shouldn't drag a mouse cursor around.
      if (event.pointerType !== "mouse" || !enabled()) return hide();
      x = event.clientX;
      y = event.clientY;
      if (!placed) {
        cx = x;
        cy = y;
        placed = true;
      }
      // Released outside the window? The pointerup never arrived, so let go here.
      if (event.buttons === 0) ring.classList.remove("press");
      home();
      ring.classList.add("on");
      update(event.target);
      if (!frame) frame = requestAnimationFrame(follow);
    },
    { passive: true },
  );
  // Scrolling moves the page under a still pointer, so look again at what's under it.
  addEventListener(
    "scroll",
    () => {
      if (ring.classList.contains("on")) update(document.elementFromPoint(x, y));
    },
    { passive: true },
  );
  addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") ring.classList.add("press");
  });
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => ring.classList.remove("press"));
  document.documentElement.addEventListener("mouseleave", hide);
  addEventListener("blur", hide);
  finePointer.addEventListener("change", hide);
  reduceMotion.addEventListener("change", hide);
  for (const dialog of document.querySelectorAll("dialog")) {
    new MutationObserver(home).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
}

/** Marquee bands drift on their own and surge with scroll speed. */
export function setUpBands({ reduceMotion }) {
  const bands = [...document.querySelectorAll(".band-track")].map((track, i) => ({
    track,
    offset: 0,
    dir: i % 2 ? 1 : -1,
  }));
  if (!bands.length) return;
  let lastY = scrollY;
  let boost = 0;
  const loop = () => {
    const dy = scrollY - lastY;
    lastY = scrollY;
    boost = boost * 0.9 + Math.abs(dy) * 0.25;
    if (!reduceMotion.matches) {
      for (const band of bands) {
        const half = band.track.scrollWidth / 2;
        band.offset = (band.offset + band.dir * (0.6 + boost)) % half;
        if (band.offset > 0) band.offset -= half;
        band.track.style.transform = `translate3d(${band.offset.toFixed(1)}px, 0, 0)`;
      }
    }
    requestAnimationFrame(loop);
  };
  loop();
}

/**
 * On wide screens the work section pins in place and the project cards slide sideways as you scroll down.
 * Narrow screens and reduced motion keep the normal stacked layout.
 */
export function setUpGallery({ pin, track, counter, reduceMotion }) {
  const wide = matchMedia("(min-width: 901px)");
  const root = document.documentElement;
  let distance = 0;

  function measure() {
    const on = wide.matches && !reduceMotion.matches;
    root.classList.toggle("hscroll", on);
    if (!on) {
      pin.style.height = "";
      track.style.transform = "";
      return;
    }
    const viewport = track.parentElement.clientWidth;
    distance = Math.max(0, track.scrollWidth - viewport);
    pin.style.height = `${distance + innerHeight}px`;
    update();
  }

  function update() {
    if (!root.classList.contains("hscroll")) return;
    const travelled = clamp(-pin.getBoundingClientRect().top, 0, distance);
    track.style.transform = `translate3d(${(-travelled).toFixed(1)}px, 0, 0)`;
    const cards = track.children.length;
    const index = distance ? Math.round((travelled / distance) * (cards - 1)) + 1 : 1;
    counter.textContent = String(index).padStart(2, "0");
  }

  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", measure);
  wide.addEventListener("change", measure);
  reduceMotion.addEventListener("change", measure);
  new ResizeObserver(measure).observe(track);
  measure();
}

/** Split a paragraph into words that light up one by one as it scrolls through the viewport. */
export function setUpStatement(paragraph, { reduceMotion }) {
  if (!paragraph) return;
  const words = paragraph.textContent.trim().split(/\s+/);
  paragraph.setAttribute("aria-label", words.join(" "));
  paragraph.replaceChildren(
    ...words.flatMap((word, i) => {
      const span = document.createElement("span");
      span.className = "word";
      span.setAttribute("aria-hidden", "true");
      span.textContent = word;
      return i < words.length - 1 ? [span, " "] : [span];
    }),
  );
  const spans = [...paragraph.querySelectorAll(".word")];
  const update = () => {
    if (reduceMotion.matches) {
      for (const span of spans) span.classList.add("lit");
      return;
    }
    const box = paragraph.getBoundingClientRect();
    const lit = Math.round(scrollProgress(box.top, box.height, innerHeight) * spans.length);
    spans.forEach((span, i) => span.classList.toggle("lit", i < lit));
  };
  addEventListener("scroll", update, { passive: true });
  update();
}

/** Wrap every letter of a heading in its own span so each can jump on hover. */
export function splitLetters(heading) {
  if (!heading) return;
  heading.setAttribute("aria-label", heading.textContent.replace(/\s+/g, " ").trim());
  let index = 0;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const fragment = document.createDocumentFragment();
        for (const char of child.textContent) {
          if (/\s/.test(char)) {
            fragment.append(char);
            continue;
          }
          const span = document.createElement("span");
          span.className = "ch";
          span.setAttribute("aria-hidden", "true");
          span.style.setProperty("--c", index++);
          span.textContent = char;
          fragment.append(span);
        }
        child.replaceWith(fragment);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        child.setAttribute("aria-hidden", "true");
        walk(child);
      }
    }
  };
  walk(heading);
}

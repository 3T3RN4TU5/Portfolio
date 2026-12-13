// The hero's "toy box": the letters of my name (plus a few shapes) fall in as chunky tiles with simple physics.
// Visitors can grab them, throw them and stack them. The physics is a tiny box simulation: gravity, bouncy walls,
// and boxes that push each other apart, which is plenty for a playful hero.

export const GRAVITY = 0.7;
const RESTITUTION = 0.38;
const AIR = 0.995;
const FLOOR_FRICTION = 0.86;
const MAX_SPEED = 42;

/**
 * Advance the simulation one step. `bodies` are {x, y, w, h, vx, vy, held?}; held bodies follow the pointer and
 * aren't moved by gravity or pushed by others. Mutates and returns `bodies`.
 */
export function step(bodies, bounds, dt = 1) {
  for (const b of bodies) {
    if (b.held) continue;
    b.vy = Math.min(b.vy + GRAVITY * dt, MAX_SPEED);
    b.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, b.vx * AIR));
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  // Several passes so stacks settle instead of sinking into each other. Tiles resting on the floor (or on a tile
  // that is) are "grounded": in a stack only the upper tile gets pushed, so stacks hold their shape.
  const order = [...bodies].sort((a, b) => b.y + b.h - (a.y + a.h)); // lowest first
  for (let pass = 0; pass < 6; pass++) {
    for (const b of bodies) {
      walls(b, bounds);
      b.grounded = b.y + b.h >= bounds.h - 0.5;
    }
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) collide(order[i], order[j]);
    }
  }
  for (const b of bodies) walls(b, bounds);
  return bodies;
}

function walls(b, { w, h }) {
  if (b.y + b.h > h) {
    b.y = h - b.h;
    if (b.vy > 0) b.vy = Math.abs(b.vy) < 1.2 ? 0 : -b.vy * RESTITUTION;
    b.vx *= FLOOR_FRICTION;
  }
  if (b.x < 0) {
    b.x = 0;
    if (b.vx < 0) b.vx = -b.vx * RESTITUTION;
  }
  if (b.x + b.w > w) {
    b.x = w - b.w;
    if (b.vx > 0) b.vx = -b.vx * RESTITUTION;
  }
  // A loose ceiling well above the stage, so a hard throw comes back down.
  const ceiling = -h * 1.5;
  if (b.y < ceiling) {
    b.y = ceiling;
    if (b.vy < 0) b.vy = 0;
  }
}

function collide(a, b) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (ox <= 0 || oy <= 0) return;
  if (a.held && b.held) return;
  // How much of the push each one takes: a held tile is an immovable hand.
  const shareA = a.held ? 0 : b.held ? 1 : 0.5;
  const shareB = 1 - shareA;

  if (ox < oy) {
    const dir = a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1;
    a.x += dir * ox * shareA;
    b.x -= dir * ox * shareB;
    bounce(a, b, "vx", dir);
  } else {
    const dir = a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1;
    const top = dir < 0 ? a : b;
    const bottom = top === a ? b : a;
    let topShare = top === a ? shareA : shareB;
    if (bottom.grounded && !top.held) topShare = 1;
    top.y -= oy * topShare;
    bottom.y += oy * (1 - topShare);
    bounce(a, b, "vy", dir);
    if (bottom.grounded || bottom.held) top.grounded = true;
    // Whatever rests on top picks up a little of the movement underneath.
    if (!top.held) top.vx += (bottom.vx - top.vx) * 0.2;
  }
}

/** Equal-mass bounce along one axis, only when the two are moving toward each other. */
function bounce(a, b, axis, dir) {
  const closing = (b[axis] - a[axis]) * dir; // > 0 means they approach
  if (closing <= 0) return;
  if (a.held) {
    b[axis] = a[axis] + (a[axis] - b[axis]) * RESTITUTION;
    return;
  }
  if (b.held) {
    a[axis] = b[axis] + (b[axis] - a[axis]) * RESTITUTION;
    return;
  }
  const mid = (a[axis] + b[axis]) / 2;
  const half = (b[axis] - a[axis]) / 2;
  a[axis] = mid + half * RESTITUTION;
  b[axis] = mid - half * RESTITUTION;
}

const COLORS = ["var(--yellow)", "var(--pink)", "var(--cyan)", "var(--lime)", "var(--violet)", "var(--orange)"];

/**
 * Build the toy box inside `container`. `tiles` are {label, shape?, color?, explore?}; letters are big, shapes small.
 * Returns {drop()} to throw everything back in from the top.
 */
export function createStage(container, { tiles, reduceMotion }) {
  const bodies = tiles.map((tile, i) => {
    const el = document.createElement(tile.explore ? "button" : "div");
    el.className = `tile${tile.shape ? ` shape ${tile.shape}` : ""}`;
    el.style.setProperty("--tile", tile.color ?? COLORS[i % COLORS.length]);
    if (tile.explore) {
      el.type = "button";
      el.dataset.explore = "";
      el.tabIndex = -1;
      el.setAttribute("aria-hidden", "true");
      el.title = "Explore the planet";
      el.dataset.cursor = "explore";
    }
    if (tile.label) el.append(tile.label);
    container.append(el);
    return { el, tile, x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0, angle: 0, tilt: ((i * 37) % 13) - 6, held: false, moved: false };
  });

  let bounds = { w: 0, h: 0 };
  let frame = 0;
  let visible = true;
  let last = 0;

  function sizes() {
    const box = container.getBoundingClientRect();
    const scaleX = bounds.w ? box.width / bounds.w : 1;
    bounds = { w: box.width, h: box.height };
    const letters = bodies.filter((b) => !b.tile.shape).length;
    const unit = Math.max(44, Math.min(170, (box.width * (box.width < 560 ? 0.95 : 0.86)) / letters));
    for (const b of bodies) {
      const big = !b.tile.shape;
      const nextW = big ? unit : unit * 0.62;
      const nextH = big ? unit * 1.16 : unit * 0.62;
      b.x *= scaleX;
      b.w = nextW;
      b.h = nextH;
      b.el.style.width = `${nextW}px`;
      b.el.style.height = `${nextH}px`;
      b.el.style.fontSize = `${(big ? unit * 0.78 : unit * 0.3).toFixed(1)}px`;
    }
  }

  /** Line everything up: letters spelling the name across the middle, shapes scattered above. */
  function arrange({ fromAbove }) {
    const letters = bodies.filter((b) => !b.tile.shape);
    const shapes = bodies.filter((b) => b.tile.shape);
    const gap = Math.max(3, bounds.w * 0.012);
    const row = letters.reduce((sum, b) => sum + b.w, 0) + gap * (letters.length - 1);
    let x = (bounds.w - row) / 2;
    letters.forEach((b, i) => {
      b.x = x;
      x += b.w + gap;
      b.y = fromAbove ? -b.h - i * 70 - 40 : bounds.h - b.h;
      b.vx = 0;
      b.vy = 0;
    });
    shapes.forEach((b, i) => {
      b.x = ((i + 0.5) / shapes.length) * (bounds.w - b.w);
      b.y = fromAbove ? -b.h - 520 - i * 90 : bounds.h - b.h - letters[0].h - 10;
      b.vx = fromAbove ? (i % 2 ? -3 : 3) : 0;
      b.vy = 0;
    });
  }

  function render() {
    for (const b of bodies) {
      const resting = Math.abs(b.vx) < 0.3 && Math.abs(b.vy) < 0.3;
      const target = b.held ? b.vx * 1.4 : resting ? b.tilt * 0.5 : Math.max(-22, Math.min(22, b.vx * 1.6));
      b.angle += (target - b.angle) * 0.18;
      b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) rotate(${b.angle.toFixed(2)}deg)`;
    }
  }

  function tick(time) {
    const dt = last ? Math.min((time - last) / 16.7, 2) : 1;
    last = time;
    step(bodies, bounds, dt);
    render();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !document.hidden && !reduceMotion.matches) frame = requestAnimationFrame(tick);
    else render();
  }

  // Grab, drag and throw.
  for (const b of bodies) {
    let grab = null;
    b.el.addEventListener("pointerdown", (event) => {
      if (reduceMotion.matches) return;
      const box = container.getBoundingClientRect();
      grab = { dx: event.clientX - box.left - b.x, dy: event.clientY - box.top - b.y, sx: event.clientX, sy: event.clientY };
      b.held = true;
      b.moved = false;
      b.el.setPointerCapture(event.pointerId);
      b.el.classList.add("held");
      container.classList.add("grabbing");
    });
    b.el.addEventListener("pointermove", (event) => {
      if (!grab) return;
      const box = container.getBoundingClientRect();
      const nx = Math.max(0, Math.min(bounds.w - b.w, event.clientX - box.left - grab.dx));
      const ny = Math.min(bounds.h - b.h, event.clientY - box.top - grab.dy);
      b.vx = b.vx * 0.4 + (nx - b.x) * 0.6;
      b.vy = b.vy * 0.4 + (ny - b.y) * 0.6;
      b.x = nx;
      b.y = ny;
      if (Math.hypot(event.clientX - grab.sx, event.clientY - grab.sy) > 5) b.moved = true;
    });
    b.el.addEventListener("lostpointercapture", () => {
      grab = null;
      b.held = false;
      b.el.classList.remove("held");
      container.classList.remove("grabbing");
    });
    // A drag shouldn't also count as a click (the planet tile opens Explore on a plain click).
    b.el.addEventListener(
      "click",
      (event) => {
        if (b.moved) event.stopImmediatePropagation();
      },
      true,
    );
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  }).observe(container);
  document.addEventListener("visibilitychange", start);
  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches) arrange({ fromAbove: false });
    start();
  });
  new ResizeObserver(() => {
    const first = !bounds.w;
    sizes();
    if (first) arrange({ fromAbove: !reduceMotion.matches });
    for (const b of bodies) walls(b, bounds);
    render();
  }).observe(container);

  return {
    /** Throw everything back in from the top. */
    drop() {
      arrange({ fromAbove: !reduceMotion.matches });
      start();
      render();
    },
  };
}

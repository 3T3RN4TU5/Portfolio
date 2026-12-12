// Explore mode: the portfolio as a tiny planet. Every project is a glowing beacon on its surface; drag to turn the
// world, click a beacon (or use the arrows) and the camera flies there, drawing your journey across the sky.

import { arcPoint, fibonacciSphere, latLng, project, rotate } from "./globe.js";

const TAU = Math.PI * 2;
const MAX_PITCH = 1.25;
const BEACON = 1.16;
const LIGHT = normalize([-0.55, 0.6, 0.7]);

function normalize([x, y, z]) {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/** Wrap an angle difference into [-π, π] so a flight always takes the short way round. */
export function shortestAngle(from, to) {
  const diff = (((to - from) % TAU) + TAU) % TAU;
  return diff > Math.PI ? diff - TAU : diff;
}

const LAT_LIMIT = (55 * Math.PI) / 180;

/**
 * Lay `count` places along a spiral from 55° north to 55° south, winding round the planet 2.5 times, so each stop
 * sits near the one before it ("next" is a short hop) and none hides at a pole.
 */
export function placeLandmarks(count) {
  const turns = 2.5;
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const lat = (1 - 2 * t) * LAT_LIMIT;
    const lng = ((t * turns * TAU) % TAU) - Math.PI;
    return { lat, lng, point: latLng(lat, lng) };
  });
}

/** The yaw and pitch that turn a place on the sphere to face the viewer head-on. */
export const facing = ({ lat, lng }) => ({ yaw: -lng, pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, lat)) });

/** Which landmark is closest to the middle of the view. */
export function nearestFacing(landmarks, yaw, pitch) {
  let best = 0;
  let bestZ = -Infinity;
  landmarks.forEach((landmark, i) => {
    const z = rotate(landmark.point, yaw, pitch)[2];
    if (z > bestZ) {
      bestZ = z;
      best = i;
    }
  });
  return best;
}

/** Smooth, repeatable "terrain" height in [-1, 1] for a point on the unit sphere: a few layers of waves. */
export function terrain([x, y, z]) {
  const a = Math.sin(x * 3.1 + 1.7) * Math.sin(y * 2.7 + 0.4) * Math.sin(z * 2.9 + 2.2);
  const b = Math.sin(x * 6.3 - z * 4.1 + 0.9) * Math.sin(y * 5.7 + x * 2.2);
  const c = Math.sin(z * 11.0 + y * 7.3) * Math.sin(x * 9.1 - 1.3);
  return Math.max(-1, Math.min(1, a * 1.3 + b * 0.45 + c * 0.18));
}

/** A tiny seeded random generator, so the sky looks the same on every visit. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createExplore(canvas, { count, names, onSelect, reduceMotion }) {
  const context = canvas.getContext("2d");
  const landmarks = placeLandmarks(count);
  const random = seeded(2410);
  const stars = Array.from({ length: 260 }, () => ({
    x: random(),
    y: random(),
    size: random() ** 3 * 1.8 + 0.3,
    phase: random() * TAU,
    depth: 0.3 + random() * 0.7,
  }));
  const surface = fibonacciSphere(2400).map((point) => ({ point, height: terrain(point) }));

  let width = 0;
  let height = 0;
  let ratio = 1;
  let yaw = facing(landmarks[0]).yaw;
  let pitch = facing(landmarks[0]).pitch;
  let selected = 0;
  let hovered = -1;
  let flight = null;
  let dragging = null;
  let spin = 0;
  let running = false;
  let frame = 0;
  let last = 0;
  let meteor = null;
  let screen = []; // where each beacon was last drawn, for hit-testing
  const journey = [0];

  function layout() {
    const wide = width > 900;
    return {
      cx: wide ? width * 0.4 : width / 2,
      cy: wide ? height / 2 : height * 0.36,
      r: wide ? Math.min(width * 0.6, height) * 0.36 : Math.min(width, height * 0.62) * 0.4,
    };
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    ratio = Math.min(devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(performance.now());
  }

  function drawSky(time, cx, cy, r) {
    const sky = context.createRadialGradient(cx, cy, r * 0.5, cx, cy, Math.max(width, height));
    sky.addColorStop(0, "#141a3a");
    sky.addColorStop(0.45, "#090b1c");
    sky.addColorStop(1, "#04050c");
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    // A faint nebula band behind everything.
    const nebula = context.createRadialGradient(width * 0.78, height * 0.22, 0, width * 0.78, height * 0.22, width * 0.5);
    nebula.addColorStop(0, "rgba(244,114,182,0.13)");
    nebula.addColorStop(0.5, "rgba(129,140,248,0.06)");
    nebula.addColorStop(1, "transparent");
    context.fillStyle = nebula;
    context.fillRect(0, 0, width, height);

    // Stars drift with the planet's turn (nearer ones more), and twinkle.
    const still = reduceMotion.matches;
    context.fillStyle = "#ffffff";
    for (const star of stars) {
      const x = (((star.x * width + yaw * 40 * star.depth) % width) + width) % width;
      const y = (((star.y * height + pitch * 30 * star.depth) % height) + height) % height;
      context.globalAlpha = still ? 0.6 * star.depth : (0.35 + 0.65 * Math.abs(Math.sin(time / 1400 + star.phase))) * star.depth;
      context.fillRect(x, y, star.size, star.size);
    }

    // Now and then a meteor streaks across.
    if (!still) {
      if (!meteor && random() < 0.004) meteor = { x: random() * width, y: random() * height * 0.4, start: time };
      if (meteor) {
        const t = (time - meteor.start) / 900;
        if (t > 1) meteor = null;
        else {
          const x = meteor.x + t * 260;
          const y = meteor.y + t * 120;
          const trail = context.createLinearGradient(x - 90, y - 42, x, y);
          trail.addColorStop(0, "transparent");
          trail.addColorStop(1, "rgba(255,255,255,0.9)");
          context.globalAlpha = 1 - t;
          context.strokeStyle = trail;
          context.lineWidth = 1.4;
          context.beginPath();
          context.moveTo(x - 90, y - 42);
          context.lineTo(x, y);
          context.stroke();
        }
      }
    }
    context.globalAlpha = 1;
  }

  function drawPlanet(cx, cy, r) {
    // A hard, flat drop shadow (neobrutalist) instead of a soft glow.
    const offset = Math.max(8, r * 0.06);
    context.fillStyle = "#ffd23f";
    context.strokeStyle = "#000";
    context.lineWidth = 4;
    context.beginPath();
    context.arc(cx + offset, cy + offset, r, 0, TAU);
    context.fill();
    context.stroke();

    // The ocean body, lit from the upper left.
    const body = context.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r);
    body.addColorStop(0, "#2b3a8f");
    body.addColorStop(0.6, "#151c4d");
    body.addColorStop(1, "#070a20");
    context.fillStyle = body;
    context.beginPath();
    context.arc(cx, cy, r, 0, TAU);
    context.fill();

    // Land and sea as dots, brighter where the light hits.
    for (const { point, height: h } of surface) {
      const p = rotate(point, yaw, pitch);
      if (p[2] <= 0) continue;
      const light = Math.max(0.3, p[0] * LIGHT[0] + p[1] * LIGHT[1] + p[2] * LIGHT[2] + 0.25);
      const [x, y] = project(p, cx, cy, r);
      // Dots shrink toward the rim, so the sphere reads as round.
      const scale = (r / 220) * (0.45 + p[2] * 0.65);
      if (h > 0.18) {
        const peak = h > 0.75;
        context.fillStyle = peak ? "#f5f3ff" : h > 0.45 ? "#5eead4" : "#22d3ee";
        context.globalAlpha = Math.min(1, light);
        context.beginPath();
        context.arc(x, y, (peak ? 2.6 : 2.1) * scale, 0, TAU);
        context.fill();
      } else {
        context.fillStyle = "#818cf8";
        context.globalAlpha = light * 0.35;
        const size = 1.6 * scale;
        context.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
    context.globalAlpha = 1;

    // Night side: a soft shadow across the lower right.
    // (The inner circle must sit inside the outer one, or canvas paints the whole disc.)
    const shade = context.createRadialGradient(cx - r * 0.45, cy - r * 0.45, r * 0.2, cx - r * 0.45, cy - r * 0.45, r * 1.75);
    shade.addColorStop(0, "transparent");
    shade.addColorStop(0.5, "transparent");
    shade.addColorStop(1, "rgba(3,4,14,0.82)");
    context.fillStyle = shade;
    context.beginPath();
    context.arc(cx, cy, r, 0, TAU);
    context.fill();

    // Thick ink outline.
    context.strokeStyle = "#000";
    context.lineWidth = 4;
    context.stroke();
  }

  /** A label as a little sticker: a filled box with an ink border and hard shadow. */
  function sticker(text, x, y, { left, active }) {
    context.font = `700 ${active ? 14 : 12}px "Space Grotesk", system-ui, sans-serif`;
    const padX = 8;
    const h = active ? 26 : 22;
    const w = context.measureText(text).width + padX * 2;
    const bx = left ? x - 14 - w : x + 14;
    const by = y - h - 6;
    context.fillStyle = "#000";
    context.fillRect(bx + 3, by + 3, w, h);
    context.fillStyle = active ? "#ff6b9d" : "#fffdf5";
    context.fillRect(bx, by, w, h);
    context.strokeStyle = "#000";
    context.lineWidth = 2;
    context.strokeRect(bx, by, w, h);
    context.fillStyle = "#111";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(text, bx + padX, by + h / 2 + 1);
    context.textBaseline = "alphabetic";
  }

  function drawJourney(time, cx, cy, r) {
    context.lineWidth = 1.6;
    for (let leg = 1; leg < journey.length; leg++) {
      const a = landmarks[journey[leg - 1]].point;
      const b = landmarks[journey[leg]].point;
      if (a === b) continue;
      const newest = leg === journey.length - 1;
      const reach = newest && flight ? ease(Math.min(1, (time - flight.start) / flight.duration)) : 1;
      let previous = null;
      for (let t = 0; t <= reach + 1e-6; t += 0.025) {
        const p = project(rotate(arcPoint(a, b, Math.min(t, reach), 0.22), yaw, pitch), cx, cy, r);
        if (previous) {
          const behind = (p[2] + previous[2]) / 2 < 0 && Math.hypot(p[0] - cx, p[1] - cy) < r;
          context.globalAlpha = behind ? 0.1 : (newest ? 0.95 : 0.4) * (0.6 + 0.4 * Math.sin(t * 20 - time / 200));
          context.strokeStyle = newest ? "#f472b6" : "#a5b4fc";
          context.beginPath();
          context.moveTo(previous[0], previous[1]);
          context.lineTo(p[0], p[1]);
          context.stroke();
        }
        previous = p;
      }
    }
    context.globalAlpha = 1;
  }

  function drawBeacons(time, cx, cy, r) {
    screen = [];
    const order = landmarks.map((landmark, i) => ({ i, base: rotate(landmark.point, yaw, pitch) })).sort((a, b) => a.base[2] - b.base[2]);
    for (const { i, base } of order) {
      const tip = base.map((v) => v * BEACON);
      const [bx, by, bz] = project(base, cx, cy, r);
      const [tx, ty] = project(tip, cx, cy, r);
      const behind = bz < 0 && Math.hypot(tx - cx, ty - cy) < r * 1.02;
      const active = i === selected;
      const hot = i === hovered;
      const visited = journey.includes(i);

      context.globalAlpha = behind ? 0.12 : 1;
      context.strokeStyle = active ? "#f472b6" : "#a5f3fc";
      context.lineWidth = active ? 2 : 1.2;
      context.beginPath();
      context.moveTo(bx, by);
      context.lineTo(tx, ty);
      context.stroke();

      const pulse = reduceMotion.matches ? 0.5 : (Math.sin(time / 380 + i) + 1) / 2;
      const size = active ? 6 : hot ? 5 : 3.5;
      context.fillStyle = active ? "#ff6b9d" : visited ? "#ffd23f" : "#4cc9f0";
      context.beginPath();
      context.arc(tx, ty, size + 1, 0, TAU);
      context.fill();
      context.strokeStyle = "#000";
      context.lineWidth = 2;
      context.stroke();

      if (active && !behind) {
        context.strokeStyle = "#f472b6";
        context.lineWidth = 1.2;
        context.globalAlpha = 1 - pulse;
        context.beginPath();
        context.arc(tx, ty, 8 + pulse * 16, 0, TAU);
        context.stroke();
        context.globalAlpha = 1;
      }

      if (!behind) {
        screen.push({ i, x: tx, y: ty });
        if (active || hot) sticker(names[i], tx, ty, { left: tx < cx, active });
      }
    }
    context.globalAlpha = 1;
    context.textAlign = "left";
  }

  function draw(time) {
    if (!width) return;
    const { cx, cy, r: base } = layout();
    // The planet dips back slightly mid-flight, like a camera pulling out and pushing in.
    const r = flight ? base * (1 - 0.1 * Math.sin(Math.PI * Math.min(1, (time - flight.start) / flight.duration))) : base;
    drawSky(time, cx, cy, r);
    drawPlanet(cx, cy, r);
    drawJourney(time, cx, cy, r);
    drawBeacons(time, cx, cy, r);
  }

  function tick(time) {
    const step = last ? Math.min((time - last) / 16.7, 3) : 1;
    last = time;
    if (flight) {
      const t = Math.min(1, (time - flight.start) / flight.duration);
      const k = ease(t);
      yaw = flight.yaw + flight.dYaw * k;
      pitch = flight.pitch + flight.dPitch * k;
      if (t === 1) flight = null;
    } else if (!dragging) {
      spin *= 0.94 ** step;
      yaw += (spin + 0.0006) * step;
    }
    draw(time);
    frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    last = 0;
    if (running && !document.hidden && !reduceMotion.matches) frame = requestAnimationFrame(tick);
    else draw(performance.now());
  }

  function select(index, { fly = true } = {}) {
    selected = ((index % count) + count) % count;
    if (journey[journey.length - 1] !== selected) journey.push(selected);
    if (journey.length > 24) journey.shift();
    const target = facing(landmarks[selected]);
    if (fly && !reduceMotion.matches) {
      const dYaw = shortestAngle(yaw, target.yaw);
      const dPitch = target.pitch - pitch;
      const distance = Math.hypot(dYaw, dPitch);
      flight = { yaw, pitch, dYaw, dPitch, start: performance.now(), duration: 700 + distance * 420 };
    } else {
      yaw = target.yaw;
      pitch = target.pitch;
      flight = null;
      draw(performance.now());
    }
    onSelect(selected);
  }

  function hit(event) {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let found = -1;
    let best = 22;
    for (const spot of screen) {
      const d = Math.hypot(spot.x - x, spot.y - y);
      if (d < best) {
        best = d;
        found = spot.i;
      }
    }
    return found;
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragging = { x: event.clientX, y: event.clientY, yaw, pitch, moved: false };
    flight = null;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("grabbing");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) {
      const next = hit(event);
      if (next !== hovered) {
        hovered = next;
        canvas.style.cursor = next >= 0 ? "pointer" : "";
        if (reduceMotion.matches) draw(performance.now());
      }
      return;
    }
    const { r } = layout();
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    if (Math.hypot(dx, dy) > 4) dragging.moved = true;
    const nextYaw = dragging.yaw + dx / r;
    spin = (nextYaw - yaw) * 0.5;
    yaw = nextYaw;
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, dragging.pitch + dy / r));
    if (reduceMotion.matches) draw(performance.now());
  });
  canvas.addEventListener("pointerup", (event) => {
    if (dragging && !dragging.moved) {
      const target = hit(event);
      if (target >= 0) select(target);
    } else if (dragging) {
      // After a drag, whatever ends up in front becomes the current stop (without flying).
      const near = nearestFacing(landmarks, yaw, pitch);
      if (near !== selected) {
        selected = near;
        if (journey[journey.length - 1] !== near) journey.push(near);
        onSelect(near);
      }
    }
  });
  canvas.addEventListener("lostpointercapture", () => {
    dragging = null;
    canvas.classList.remove("grabbing");
  });

  document.addEventListener("visibilitychange", start);
  reduceMotion.addEventListener("change", start);
  new ResizeObserver(resize).observe(canvas);

  return {
    select,
    next: () => select(selected + 1),
    previous: () => select(selected - 1),
    get selected() {
      return selected;
    },
    /** Start or stop animating (when the explore view opens or closes). */
    setRunning(on) {
      running = on;
      if (on) resize();
      start();
    },
  };
}

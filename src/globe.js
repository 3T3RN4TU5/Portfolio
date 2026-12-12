// The hero planet on a canvas: a cartoon world with halftone continents, a striped night side, a chunky ring,
// labelled moons and one pin for every project. Drag to spin it; it keeps turning on its own.

/** Evenly spread points on a unit sphere (Fibonacci lattice). */
export function fibonacciSphere(count) {
  const points = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const radius = Math.sqrt(1 - y * y);
    const theta = golden * i;
    points.push([Math.cos(theta) * radius, y, Math.sin(theta) * radius]);
  }
  return points;
}

/** Rotate a point by yaw (around y) and then pitch (around x). */
export function rotate([x, y, z], yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
}

/** Roll a point around the z axis (the line of sight). */
export function roll([x, y, z], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c, z];
}


/** Orthographic projection to canvas pixels; z > 0 faces the viewer. */
export const project = ([x, y, z], cx, cy, radius) => [cx + x * radius, cy - y * radius, z];

/** A point on a circle of latitude/longitude, for drawing grid lines. */
export function latLng(lat, lng) {
  return [Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng)];
}

/** Spherical interpolation between two unit vectors, lifted off the surface by `lift` at the middle. */
export function arcPoint(a, b, t, lift = 0.25) {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  const s = Math.sin(omega) || 1;
  const wa = Math.sin((1 - t) * omega) / s;
  const wb = Math.sin(t * omega) / s;
  const height = 1 + lift * Math.sin(Math.PI * t);
  return [(a[0] * wa + b[0] * wb) * height, (a[1] * wa + b[1] * wb) * height, (a[2] * wa + b[2] * wb) * height];
}

/** Rough continents: > 0 is land. Smooth, seeded sine noise so the map is the same on every visit. */
export function landmass([x, y, z]) {
  const a = Math.sin(x * 2.6 + 0.8) * Math.sin(y * 2.3 - 0.5) * Math.sin(z * 2.4 + 1.9);
  const b = Math.sin(x * 5.2 - z * 3.7 + 0.3) * Math.sin(y * 4.8 + x * 1.9);
  return Math.max(-1, Math.min(1, a * 1.5 + b * 0.4 + 0.08));
}

/** How many project pins stand on the planet: one for every project I've built. */
export const PROJECT_COUNT = 80;

const RING_INNER = 1.32;
const RING_OUTER = 1.7;
const RING_ROLL = 0.38;
const MOONS = [
  { label: "TS", radius: 1.85, speed: 1 / 5200, phase: 0.4, incline: 0.25, size: 17 },
  { label: "React", radius: 1.88, speed: 1 / 7600, phase: 2.6, incline: -0.18, size: 22 },
  { label: "Node", radius: 1.92, speed: 1 / 6400, phase: 4.4, incline: 0.32, size: 20 },
];
const SPARKLES = [
  [0.1, 0.14, 1],
  [0.88, 0.1, 0.8],
  [0.92, 0.72, 1.1],
  [0.07, 0.8, 0.7],
  [0.55, 0.06, 0.6],
  [0.3, 0.93, 0.6],
];

export function createGlobe(canvas, { reduceMotion }) {
  const context = canvas.getContext("2d");
  const surface = fibonacciSphere(1500).map((point) => ({ point, land: landmass(point) }));
  const pins = fibonacciSphere(PROJECT_COUNT).map((point, i) => ({ point, color: i % 5 }));
  const home = latLng(0.42, 0.9);
  let colors = readColors();
  let size = 0;
  let ratio = 1;
  let yaw = 0.6;
  let velocity = 0;
  let tiltX = 0;
  let tiltY = 0;
  let dragging = null;
  let frame = 0;
  let visible = true;
  let last = 0;

  function readColors() {
    const style = getComputedStyle(canvas);
    const v = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
    return {
      ink: "#111",
      sea: v("--cyan", "#4cc9f0"),
      land: v("--lime", "#a3e635"),
      ring: v("--yellow", "#ffd23f"),
      shadow: v("--hard", "#ffd23f"),
      pins: [v("--pink", "#ff6b9d"), v("--yellow", "#ffd23f"), v("--violet", "#a78bfa"), v("--orange", "#ff8a3d"), "#fff"],
      moons: [v("--pink", "#ff6b9d"), v("--violet", "#a78bfa"), v("--orange", "#ff8a3d")],
      sparkle: v("--text", "#f6f3ea"),
    };
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    ratio = Math.min(devicePixelRatio || 1, 2);
    size = Math.min(box.width, box.height);
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(performance.now());
  }

  /** The ring lies in a tilted plane that only follows the pointer lean, not the spin. */
  const ringPoint = (t, radius, pitch) => rotate(roll([Math.cos(t) * radius, 0, Math.sin(t) * radius], RING_ROLL), tiltX, pitch - 0.12);

  /** Draw the half of the ring that is behind (front = false) or in front of (front = true) the planet. */
  function drawRing(cx, cy, r, pitch, front) {
    const steps = 96;
    const inner = [];
    const outer = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      inner.push(project(ringPoint(t, RING_INNER, pitch), cx, cy, r));
      outer.push(project(ringPoint(t, RING_OUTER, pitch), cx, cy, r));
    }
    context.globalAlpha = 1;
    context.lineJoin = "round";
    for (let i = 0; i < steps; i++) {
      const isFront = inner[i][2] + inner[i + 1][2] >= 0;
      if (isFront !== front) continue;
      context.fillStyle = colors.ring;
      context.beginPath();
      context.moveTo(inner[i][0], inner[i][1]);
      context.lineTo(outer[i][0], outer[i][1]);
      context.lineTo(outer[i + 1][0], outer[i + 1][1]);
      context.lineTo(inner[i + 1][0], inner[i + 1][1]);
      context.closePath();
      context.fill();
      context.strokeStyle = colors.ring;
      context.lineWidth = 1;
      context.stroke(); // hides hairline seams between segments
      // A darker groove partway across the band.
      context.strokeStyle = "rgba(17,17,17,.35)";
      context.lineWidth = 1.5;
      const g = 0.62;
      context.beginPath();
      context.moveTo(inner[i][0] + (outer[i][0] - inner[i][0]) * g, inner[i][1] + (outer[i][1] - inner[i][1]) * g);
      context.lineTo(inner[i + 1][0] + (outer[i + 1][0] - inner[i + 1][0]) * g, inner[i + 1][1] + (outer[i + 1][1] - inner[i + 1][1]) * g);
      context.stroke();
    }
    // Ink edges as continuous lines over each visible run, so they read as one clean outline.
    context.strokeStyle = colors.ink;
    context.lineWidth = 3;
    context.lineCap = "round";
    for (const edge of [inner, outer]) {
      context.beginPath();
      let drawing = false;
      for (let i = 0; i < steps; i++) {
        const isFront = inner[i][2] + inner[i + 1][2] >= 0;
        if (isFront !== front) {
          drawing = false;
          continue;
        }
        if (!drawing) context.moveTo(edge[i][0], edge[i][1]);
        context.lineTo(edge[i + 1][0], edge[i + 1][1]);
        drawing = true;
      }
      context.stroke();
    }
  }

  function moonPosition(moon, time, pitch) {
    const t = moon.phase + (reduceMotion.matches ? 0 : time * moon.speed * Math.PI * 2);
    return rotate(roll([Math.cos(t) * moon.radius, 0, Math.sin(t) * moon.radius], RING_ROLL + moon.incline), tiltX, pitch - 0.12);
  }

  function drawMoon(moon, index, [x, y], cx, cy, r) {
    const s = moon.size * (r / 140);
    context.globalAlpha = 1;
    context.fillStyle = colors.ink;
    context.beginPath();
    context.arc(x + 3, y + 3, s, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = colors.moons[index % colors.moons.length];
    context.strokeStyle = colors.ink;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(x, y, s, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = colors.ink;
    context.font = `700 ${Math.max(9, s * (moon.label.length > 2 ? 0.62 : 0.85)).toFixed(1)}px "Space Grotesk", system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(moon.label, x, y + 1);
  }

  function sparkle(x, y, s) {
    context.beginPath();
    context.moveTo(x, y - s);
    context.quadraticCurveTo(x, y, x + s, y);
    context.quadraticCurveTo(x, y, x, y + s);
    context.quadraticCurveTo(x, y, x - s, y);
    context.quadraticCurveTo(x, y, x, y - s);
    context.fill();
  }

  function draw(time) {
    const width = canvas.width / ratio;
    const height = canvas.height / ratio;
    const cx = width / 2;
    const cy = height / 2;
    const r = size * 0.25;
    const pitch = -0.32 + tiltY;
    const turn = yaw + tiltX;
    context.clearRect(0, 0, width, height);
    context.globalAlpha = 1;

    // Twinkling sparkles in the background.
    context.fillStyle = colors.sparkle;
    SPARKLES.forEach(([sx, sy, scale], i) => {
      const pulse = reduceMotion.matches ? 1 : 0.6 + 0.4 * Math.sin(time / 600 + i * 1.7);
      sparkle(sx * width, sy * height, 7 * scale * pulse);
    });

    // Moons and ring behind the planet.
    const moons = MOONS.map((moon, i) => ({ moon, i, p: moonPosition(moon, time, pitch) }));
    for (const { moon, i, p } of moons) if (p[2] < 0) drawMoon(moon, i, project(p, cx, cy, r), cx, cy, r);
    drawRing(cx, cy, r, pitch, false);

    // Hard offset shadow, then the ocean.
    context.fillStyle = colors.shadow;
    context.beginPath();
    context.arc(cx + 8, cy + 8, r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = colors.sea;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();

    context.save();
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.clip();

    // Continents as chunky halftone dots; the sea gets faint ripples.
    const dot = Math.max(1.6, r / 52);
    for (const { point, land } of surface) {
      const [x, y, z] = project(rotate(point, turn, pitch), cx, cy, r);
      if (z <= 0) continue;
      if (land > 0) {
        context.fillStyle = colors.land;
        context.beginPath();
        context.arc(x, y, dot * (0.75 + Math.min(land, 0.6)) * (0.55 + z * 0.45), 0, Math.PI * 2);
        context.fill();
      } else if (land < -0.55) {
        context.fillStyle = "rgba(255,255,255,.35)";
        context.fillRect(x - dot * 0.4, y - 0.5, dot * 0.8, 1);
      }
    }

    // The night side: a crescent of diagonal ink stripes.
    context.beginPath();
    context.rect(cx - r, cy - r, r * 2, r * 2);
    context.arc(cx - r * 0.32, cy - r * 0.3, r * 1.12, 0, Math.PI * 2);
    context.clip("evenodd");
    context.strokeStyle = "rgba(17,17,17,.45)";
    context.lineWidth = Math.max(2, r / 40);
    const gap = Math.max(6, r / 16);
    context.beginPath();
    for (let k = -r * 2; k < r * 2; k += gap) {
      context.moveTo(cx + k - r, cy + r);
      context.lineTo(cx + k + r, cy - r);
    }
    context.stroke();
    context.restore();

    // One pin for every project, standing up off the surface.
    const pinLift = 1 + 10 / r;
    for (const pin of pins) {
      const base = rotate(pin.point, turn, pitch);
      if (base[2] < 0.25) continue;
      const tip = project(base.map((c) => c * pinLift), cx, cy, r);
      const foot = project(base, cx, cy, r);
      context.globalAlpha = Math.min(1, base[2] * 2.2);
      context.strokeStyle = colors.ink;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(foot[0], foot[1]);
      context.lineTo(tip[0], tip[1]);
      context.stroke();
      context.fillStyle = colors.pins[pin.color];
      context.beginPath();
      context.arc(tip[0], tip[1], Math.max(2.2, r / 48), 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
    context.globalAlpha = 1;

    // Outline.
    context.strokeStyle = colors.ink;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.stroke();

    // A "hi!" flag planted at home.
    const homeNow = rotate(home, turn, pitch);
    if (homeNow[2] > 0.05) {
      const foot = project(homeNow, cx, cy, r);
      const top = project(homeNow.map((c) => c * (1 + 34 / r)), cx, cy, r);
      context.globalAlpha = Math.min(1, homeNow[2] * 3);
      context.strokeStyle = colors.ink;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(foot[0], foot[1]);
      context.lineTo(top[0], top[1]);
      context.stroke();
      const wave = reduceMotion.matches ? 0 : Math.sin(time / 260) * 2;
      const fw = 30;
      const fh = 20;
      context.fillStyle = colors.pins[0];
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(top[0], top[1]);
      context.lineTo(top[0] + fw, top[1] + wave);
      context.lineTo(top[0] + fw, top[1] + fh + wave);
      context.lineTo(top[0], top[1] + fh);
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = colors.ink;
      context.font = '700 12px "Space Grotesk", system-ui, sans-serif';
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("hi!", top[0] + fw / 2, top[1] + fh / 2 + wave / 2);
      context.globalAlpha = 1;
    }

    // Ring and moons in front.
    drawRing(cx, cy, r, pitch, true);
    for (const { moon, i, p } of moons) if (p[2] >= 0) drawMoon(moon, i, project(p, cx, cy, r), cx, cy, r);
  }

  function tick(time) {
    const step = last ? Math.min((time - last) / 16.7, 3) : 1;
    last = time;
    if (!dragging) {
      velocity *= 0.95 ** step;
      yaw += (0.0035 + velocity) * step;
    }
    draw(time);
    frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !document.hidden && !reduceMotion.matches) frame = requestAnimationFrame(tick);
    else draw(performance.now());
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragging = { x: event.clientX, yaw, time: event.timeStamp };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("grabbing");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    const next = dragging.yaw + dx / (size * 0.5);
    velocity = (next - yaw) * 0.5;
    yaw = next;
    if (reduceMotion.matches) draw(performance.now());
  });
  canvas.addEventListener("lostpointercapture", () => {
    dragging = null;
    canvas.classList.remove("grabbing");
  });

  // The globe leans gently toward the pointer.
  addEventListener("pointermove", (event) => {
    if (reduceMotion.matches || event.pointerType !== "mouse") return;
    tiltX = (event.clientX / innerWidth - 0.5) * 0.35;
    tiltY = (event.clientY / innerHeight - 0.5) * 0.25;
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  }).observe(canvas);
  document.addEventListener("visibilitychange", start);
  reduceMotion.addEventListener("change", start);
  new ResizeObserver(resize).observe(canvas);

  return {
    /** Pick up new colours after a theme change. */
    refresh() {
      colors = readColors();
      draw(performance.now());
    },
  };
}

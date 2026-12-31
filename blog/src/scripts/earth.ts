import { LAND_BITS, LAND_ROWS } from "../data/land";

/** Seconds for one full turn of the globe. */
const TURN_SECONDS = 90;
/** Longitude facing the viewer at the start: Europe and Africa. */
const START_LONGITUDE = 15;
/** Globe radius as a share of half the canvas; the rest is room for the rim glow. */
const RADIUS = 0.9;
/** Dots are drawn in batches of equal opacity, which is much faster than one by one. */
const SHADES = 16;
/** Dots fade out towards the edge, starting at this depth (0 is the edge, 1 the point nearest the viewer). */
const FADE_DEPTH = 0.45;
/** Blue of the glow around the edge: deeper than the accent, so the white line stands out. */
const GLOW = "#2f7df6";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

// The axis leans to the right, and the north tips towards the viewer.
const ROLL = radians(-18);
const PITCH = radians(18);
/** Direction of the light: upper right, a little in front. Unit length. */
const SUN = [0.68, 0.46, 0.57];

interface Dot {
  /** Distance from the axis, height along it, and longitude in radians. */
  ring: number;
  height: number;
  longitude: number;
}

/** One dot for every spot of land; the sea stays clear. */
function readDots(): Dot[] {
  const bits = atob(LAND_BITS);
  const dots: Dot[] = [];
  let index = 0;
  for (let row = 0; row < LAND_ROWS; row++) {
    const latitude = Math.PI / 2 - ((row + 0.5) * Math.PI) / LAND_ROWS;
    const count = Math.max(1, Math.round(2 * LAND_ROWS * Math.cos(latitude)));
    for (let i = 0; i < count; i++, index++) {
      const land = ((bits.charCodeAt(index >> 3) >> (index & 7)) & 1) === 1;
      if (!land) continue;
      dots.push({
        ring: Math.cos(latitude),
        height: Math.sin(latitude),
        longitude: ((i + 0.5) / count) * 2 * Math.PI - Math.PI,
      });
    }
  }
  return dots;
}

interface EarthOptions {
  /** Called when the globe starts or stops being able to turn (reduced motion turns it off). */
  onAnimated?: (animated: boolean) => void;
}

/**
 * Draw a slowly turning, dotted Earth on a square `canvas`. It runs only while
 * the canvas is on screen and the tab is visible. With reduced motion it draws
 * one still frame.
 */
export function mountEarth(canvas: HTMLCanvasElement, { onAnimated }: EarthOptions = {}) {
  const context = canvas.getContext("2d");
  if (!context) return { setPaused() {} };
  const ctx = context;
  const body = document.createElement("canvas");
  const bodyCtx = body.getContext("2d")!;

  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue("--color-accent");
  const highlight = styles.getPropertyValue("--color-accent-strong");
  const white = styles.getPropertyValue("--color-ink");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const dots = readDots();

  let onScreen = false;
  let paused = false;
  let frame = 0;
  let last = 0;
  let angle = radians(-START_LONGITUDE);

  /** Everything but the dots. It never changes, so it is drawn once per size and reused in every frame. */
  function drawBody() {
    const size = (body.width = body.height = canvas.width);
    const centre = size / 2;
    const radius = centre * RADIUS;
    const tint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

    // Plain white looks yellow next to this much blue, so the line gets some of the accent.
    const ice = `color-mix(in srgb, ${white} 45%, ${highlight})`;

    // Halo: a thin white line on the edge itself, then blue fading into space, on the lit side only.
    const halo = bodyCtx.createRadialGradient(centre, centre, radius * 0.99, centre, centre, radius * 1.1);
    halo.addColorStop(0, tint(ice, 63));
    halo.addColorStop(0.1, tint(ice, 63));
    halo.addColorStop(0.18, tint(highlight, 49));
    halo.addColorStop(0.32, tint(GLOW, 41));
    halo.addColorStop(0.55, tint(GLOW, 17));
    halo.addColorStop(0.78, tint(GLOW, 5));
    halo.addColorStop(1, tint(GLOW, 0));
    bodyCtx.fillStyle = halo;
    bodyCtx.fillRect(0, 0, size, size);
    const fade = bodyCtx.createLinearGradient(
      centre - radius * 0.6, centre + radius * 0.4, centre + radius * 0.75, centre - radius * 0.5,
    );
    fade.addColorStop(0, "transparent");
    fade.addColorStop(1, "#000");
    bodyCtx.globalCompositeOperation = "destination-in";
    bodyCtx.fillStyle = fade;
    bodyCtx.fillRect(0, 0, size, size);
    bodyCtx.globalCompositeOperation = "source-over";

    // The ocean: blue where the light falls, sinking to navy on the far side.
    const ocean = bodyCtx.createRadialGradient(
      centre + radius * 0.5, centre - radius * 0.36, 0, centre + radius * 0.2, centre - radius * 0.15, radius * 1.3,
    );
    ocean.addColorStop(0, "#1a4a78");
    ocean.addColorStop(0.25, "#153c63");
    ocean.addColorStop(0.5, "#102a47");
    ocean.addColorStop(0.75, "#0d1c2f");
    ocean.addColorStop(1, "#0b1420");
    bodyCtx.fillStyle = ocean;
    bodyCtx.beginPath();
    bodyCtx.arc(centre, centre, radius, 0, 2 * Math.PI);
    bodyCtx.fill();

    // The same glow on the inside of the edge. Its circle is shifted away from the light, so it
    // is strong on the lit side and only just keeps the outline on the dark side.
    const x = centre - radius * 0.1;
    const y = centre + radius * 0.07;
    const air = bodyCtx.createRadialGradient(x, y, radius * 0.8, x, y, radius * 1.122);
    air.addColorStop(0, tint(GLOW, 0));
    air.addColorStop(0.4, tint(GLOW, 8));
    air.addColorStop(0.75, tint(GLOW, 24));
    air.addColorStop(0.93, tint(GLOW, 49));
    air.addColorStop(0.975, tint(highlight, 52));
    air.addColorStop(1, tint(ice, 63));
    bodyCtx.fillStyle = air;
    bodyCtx.fill();
  }

  function draw() {
    const size = canvas.width;
    if (!size) return;
    const centre = size / 2;
    const radius = centre * RADIUS;
    const dotSize = (radius * Math.PI) / LAND_ROWS / 2.9;
    const [cosRoll, sinRoll, cosPitch, sinPitch] = [Math.cos(ROLL), Math.sin(ROLL), Math.cos(PITCH), Math.sin(PITCH)];

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(body, 0, 0);

    const shades = Array.from({ length: SHADES }, () => new Path2D());
    for (const dot of dots) {
      const longitude = dot.longitude + angle;
      const x0 = dot.ring * Math.sin(longitude);
      const z0 = dot.ring * Math.cos(longitude);
      const y1 = dot.height * cosPitch - z0 * sinPitch;
      const z = dot.height * sinPitch + z0 * cosPitch;
      if (z < 0.03) continue; // far side
      const x = x0 * cosRoll - y1 * sinRoll;
      const y = x0 * sinRoll + y1 * cosRoll;

      // Dots shrink towards the edge, as they would on a real sphere.
      const r = dotSize * (0.4 + 0.6 * z);
      const light = Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]);
      const near = Math.min(1, z / FADE_DEPTH);
      const opacity = (0.24 + 0.76 * light) * near * near * (3 - 2 * near);
      const path = shades[Math.min(SHADES - 1, Math.floor(opacity * SHADES))];
      const px = centre + x * radius;
      const py = centre - y * radius;
      path.moveTo(px + r, py);
      path.arc(px, py, r, 0, 2 * Math.PI);
    }

    shades.forEach((path, shade) => {
      const opacity = (shade + 0.5) / SHADES;
      ctx.globalAlpha = opacity;
      ctx.fillStyle = opacity > 0.78 ? highlight : accent;
      ctx.fill(path);
    });
    ctx.globalAlpha = 1;
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    // After a break (hidden tab, pause) carry on from where the globe stopped.
    angle += ((Math.min(now - last, 100) / 1000) * 2 * Math.PI) / TURN_SECONDS;
    last = now;
    draw();
  }

  /** Start or stop turning, depending on what the page and the visitor allow right now. */
  function update() {
    const run = onScreen && !paused && !document.hidden && !reducedMotion.matches;
    if (run && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function resize() {
    const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    if (canvas.width === size) return;
    canvas.width = canvas.height = size;
    if (size) drawBody();
    draw();
  }

  resize();
  onAnimated?.(!reducedMotion.matches);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener("visibilitychange", update);
  reducedMotion.addEventListener("change", () => {
    onAnimated?.(!reducedMotion.matches);
    update();
  });

  return {
    setPaused(value: boolean) {
      paused = value;
      update();
    },
  };
}

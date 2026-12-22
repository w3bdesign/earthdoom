import { LAND_BITS, LAND_ROWS } from "../data/land";

/** Seconds for one full turn of the globe. */
const TURN_SECONDS = 90;
/** Longitude facing the viewer at the start: Europe and Africa. */
const START_LONGITUDE = 15;
/** Globe radius as a share of half the canvas; the rest is room for the rim glow. */
const RADIUS = 0.9;
/** Dots are drawn in batches of equal brightness, which is much faster than one by one. */
const SHADES = 10;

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
  land: boolean;
}

function readDots(): Dot[] {
  const bits = atob(LAND_BITS);
  const dots: Dot[] = [];
  let index = 0;
  for (let row = 0; row < LAND_ROWS; row++) {
    const latitude = Math.PI / 2 - ((row + 0.5) * Math.PI) / LAND_ROWS;
    const count = Math.max(1, Math.round(2 * LAND_ROWS * Math.cos(latitude)));
    for (let i = 0; i < count; i++, index++) {
      const land = ((bits.charCodeAt(index >> 3) >> (index & 7)) & 1) === 1;
      // The sea keeps one dot in four: just enough to show the curve of the globe.
      if (!land && (row % 2 || i % 2)) continue;
      dots.push({
        ring: Math.cos(latitude),
        height: Math.sin(latitude),
        longitude: ((i + 0.5) / count) * 2 * Math.PI - Math.PI,
        land,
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

  const styles = getComputedStyle(canvas);
  const accent = styles.getPropertyValue("--color-accent");
  const highlight = styles.getPropertyValue("--color-accent-strong");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const dots = readDots();

  let onScreen = false;
  let paused = false;
  let frame = 0;
  let last = 0;
  let angle = radians(-START_LONGITUDE);

  function drawBody(centre: number, radius: number) {
    // Rim glow, on the lit side only.
    const glow = ctx.createRadialGradient(centre, centre, radius * 0.97, centre, centre, radius * 1.1);
    glow.addColorStop(0, `color-mix(in srgb, ${accent} 42%, transparent)`);
    glow.addColorStop(0.25, `color-mix(in srgb, ${accent} 16%, transparent)`);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const fade = ctx.createLinearGradient(
      centre - radius * 0.5, centre + radius * 0.35, centre + radius * 0.75, centre - radius * 0.5,
    );
    fade.addColorStop(0, "transparent");
    fade.addColorStop(1, "#000");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";

    // The sphere itself: dark, lifting to blue towards the light.
    const light = ctx.createRadialGradient(
      centre + radius * 0.55, centre - radius * 0.4, 0, centre + radius * 0.2, centre - radius * 0.15, radius * 1.35,
    );
    light.addColorStop(0, "#14385a");
    light.addColorStop(0.45, "#0e2138");
    light.addColorStop(1, "#0a111b");
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(centre, centre, radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  function draw() {
    const size = canvas.width;
    if (!size) return;
    const centre = size / 2;
    const radius = centre * RADIUS;
    const dotSize = (radius * Math.PI) / LAND_ROWS / 2.9;
    const [cosRoll, sinRoll, cosPitch, sinPitch] = [Math.cos(ROLL), Math.sin(ROLL), Math.cos(PITCH), Math.sin(PITCH)];

    ctx.clearRect(0, 0, size, size);
    drawBody(centre, radius);

    const landShades = Array.from({ length: SHADES }, () => new Path2D());
    const sea = new Path2D();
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
      const r = dotSize * (0.4 + 0.6 * z) * (dot.land ? 1 : 0.5);
      const light = Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]);
      const path = dot.land ? landShades[Math.min(SHADES - 1, Math.floor(light * SHADES))] : sea;
      const px = centre + x * radius;
      const py = centre - y * radius;
      path.moveTo(px + r, py);
      path.arc(px, py, r, 0, 2 * Math.PI);
    }

    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.22;
    ctx.fill(sea);
    landShades.forEach((path, shade) => {
      const level = shade / (SHADES - 1);
      ctx.globalAlpha = 0.24 + 0.76 * level;
      ctx.fillStyle = level > 0.72 ? highlight : accent;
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

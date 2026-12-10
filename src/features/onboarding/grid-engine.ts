// The interactive grid behind the onboarding box, from the marketing site's
// grid (marketing/src/grid.ts): a lattice of grey squares with white rules.
// Squares near the pointer round off and shrink a little; a click on the
// grid, or moving on to the next screen, sends a ripple across it. The
// squares stay still for people who prefer reduced motion.

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));

export type Grid = {
  /** Send a ripple out from a point in the grid (default: the centre). */
  pulse(x?: number, y?: number): void;
  destroy(): void;
};

/**
 * Draw the grid onto `canvas`, sized to `root`. Clicks inside `ignore`
 * (the content box) don't ripple.
 */
export function mountGrid(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  ignore = ".onb-box",
): Grid {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { pulse() {}, destroy() {} };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let cell = 32;
  let surface = "#f0f0f0";
  let line = "#ffffff";
  let frame = 0;
  let time = 0;
  let last = 0;
  let pointer = { x: -9999, y: -9999 };
  let wave: { x: number; y: number; time: number } | null = null;
  let destroyed = false;

  const moving = () => !reduced.matches && !document.hidden;

  function measure() {
    if (destroyed) return;
    const style = getComputedStyle(root);
    cell = parseFloat(style.getPropertyValue("--veroni-cell")) || 32;
    surface = style.getPropertyValue("--veroni-ground").trim() || surface;
    line = style.getPropertyValue("--veroni-rule").trim() || line;
    width = root.clientWidth;
    height = root.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }

  // How much the pointer (or the ripple) is pressing on a square, 0 to 1.
  function energy(cx: number, cy: number) {
    if (!moving()) return 0;
    const hover = clamp(
      1 - Math.hypot(cx - pointer.x, cy - pointer.y) / (cell * 4),
    );
    let ripple = 0;
    if (wave) {
      const age = (time - wave.time) / 1000;
      ripple =
        Math.exp(
          -Math.pow((Math.hypot(cx - wave.x, cy - wave.y) - age * 520) / cell, 2),
        ) * clamp(1 - age / 1.8);
    }
    return Math.max(hover, ripple);
  }

  function paint() {
    if (!width || destroyed) return;
    const c = ctx!;
    // White underneath, so rounded squares show the rules between them
    // rather than the CSS lattice behind the canvas.
    c.fillStyle = line;
    c.fillRect(0, 0, width, height);
    const near = (x: number, y: number) =>
      wave !== null ||
      (pointer.x > x - cell * 5 &&
        pointer.x < x + cell * 6 &&
        pointer.y > y - cell * 5 &&
        pointer.y < y + cell * 6);
    // Untouched squares are drawn flat to keep each frame cheap; only those
    // under the pointer or ripple are rounded.
    const flat = new Path2D();
    const pressed = new Path2D();
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        const a = near(x, y) ? clamp(energy(x + cell / 2, y + cell / 2)) : 0;
        if (a > 0.01) {
          const inset = a * cell * 0.08;
          pressed.roundRect(
            x + inset,
            y + inset,
            cell - inset * 2,
            cell - inset * 2,
            a * cell * 0.42,
          );
        } else flat.rect(x, y, cell, cell);
      }
    }
    c.fillStyle = surface;
    c.fill(flat);
    c.fill(pressed);
    // White rules, one origin across the whole grid.
    c.strokeStyle = line;
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= width; x += cell) {
      c.moveTo(Math.round(x) + 0.5, 0);
      c.lineTo(Math.round(x) + 0.5, height);
    }
    for (let y = 0; y <= height; y += cell) {
      c.moveTo(0, Math.round(y) + 0.5);
      c.lineTo(width, Math.round(y) + 0.5);
    }
    c.stroke();
  }

  function tick(now: number) {
    frame = 0;
    if (destroyed) return;
    if (!last) last = now;
    time += Math.min(now - last, 64);
    last = now;
    if (wave && time - wave.time > 1800) wave = null;
    paint();
    // Keep animating only while something is moving.
    if (moving() && (wave || pointer.x > -9999)) wake();
    else last = 0;
  }
  function wake() {
    if (!destroyed && !frame && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  function onPointer(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    const box = root.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
    wake();
  }
  function onLeave() {
    pointer = { x: -9999, y: -9999 };
    wake();
  }
  function onClick(event: MouseEvent) {
    if (!moving() || (event.target as Element | null)?.closest(ignore)) return;
    const box = root.getBoundingClientRect();
    wave = { x: event.clientX - box.left, y: event.clientY - box.top, time };
    wake();
  }
  function onPreference() {
    pointer = { x: -9999, y: -9999 };
    wave = null;
    paint();
  }

  const observer = new ResizeObserver(measure);
  observer.observe(root);
  root.addEventListener("pointermove", onPointer);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("click", onClick);
  reduced.addEventListener("change", onPreference);
  measure();

  return {
    pulse(x = width / 2, y = height / 2) {
      if (!moving()) return;
      wave = { x, y, time };
      wake();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointermove", onPointer);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("click", onClick);
      reduced.removeEventListener("change", onPreference);
    },
  };
}

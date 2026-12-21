import { useEffect, useRef } from "react";

const EMBERS = Array.from({ length: 25 }, (_, i) => ({
  x: ((i * 37 + 11) % 103) / 103,
  phase: ((i * 29 + 17) % 101) / 101,
  lifetime: 8 + (i % 7) * 1.6,
  size: 7 + (i % 6) * 2,
}));

function emberSprite() {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 24;
  const ctx = sprite.getContext("2d");
  if (!ctx) return sprite;
  const glow = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
  glow.addColorStop(0, "#fff3ca");
  glow.addColorStop(0.14, "#ffcc7d");
  glow.addColorStop(0.33, "rgba(245, 121, 41, 0.56)");
  glow.addColorStop(1, "rgba(208, 55, 24, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 24, 24);
  return sprite;
}

export function TitleBackdrop() {
  const art = useRef<HTMLDivElement>(null);
  const haze = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const painting = art.current!;
    const mist = haze.current!;
    const surface = canvas.current!;
    const ctx = surface.getContext("2d");
    const sprite = ctx && emberSprite();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const measure = new URLSearchParams(location.search).get("titlePerf") === "1";
    let width = 1, height = 1;
    let frame = 0, previous = 0, elapsed = 0;
    let targetX = 0, targetY = 0, x = 0, y = 0;

    function resize() {
      const clientWidth = surface.clientWidth;
      const clientHeight = surface.clientHeight;
      const ratio = Math.min(1, 1280 / clientWidth, 720 / clientHeight);
      width = surface.width = Math.max(1, Math.round(clientWidth * ratio));
      height = surface.height = Math.max(1, Math.round(clientHeight * ratio));
    }

    function draw(now: number) {
      const start = measure ? performance.now() : 0;
      const step = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
      previous = now;
      elapsed += step;
      const ease = 1 - Math.exp(-step * 3);
      x += (targetX - x) * ease;
      y += (targetY - y) * ease;
      const driftX = Math.sin(elapsed * 0.29);
      const driftY = Math.cos(elapsed * 0.23);
      painting.style.transform = `translate3d(${driftX * 4 + x * 5}px, ${driftY * 3 + y * 4}px, 0)`;
      mist.style.transform = `translate3d(${driftX * -16 + x * 14}px, ${driftY * -8 + y * 10}px, 0)`;

      if (ctx && sprite) {
        ctx.clearRect(0, 0, width, height);
        EMBERS.forEach(({ x: emberX, phase, lifetime, size: emberSize }, i) => {
          const age = (phase + elapsed / lifetime) % 1;
          const fade = Math.sin(age * Math.PI);
          const offset = Math.sin(elapsed * 0.7 + i * 2) * 0.024 + age * 0.07;
          const px = (emberX + offset) * width + x * 18;
          const py = (1.04 - age * 0.94) * height + y * 12;
          const size = emberSize * (1 - age * 0.6);
          ctx.globalAlpha = fade * (0.48 + (i % 4) * 0.14);
          ctx.drawImage(sprite, px - size / 2, py - size / 2, size, size);
        });
      }
      if (measure) performance.measure("vm-title-frame", { start, end: performance.now() });
      frame = requestAnimationFrame(draw);
    }

    function syncMotion() {
      cancelAnimationFrame(frame);
      previous = 0;
      if (reduced.matches) {
        painting.style.removeProperty("transform");
        mist.style.removeProperty("transform");
        ctx?.clearRect(0, 0, width, height);
      } else if (!document.hidden) {
        frame = requestAnimationFrame(draw);
      }
    }

    function aim(event: PointerEvent) {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      targetX = (event.clientX / window.innerWidth) * 2 - 1;
      targetY = (event.clientY / window.innerHeight) * 2 - 1;
    }
    function center() {
      targetX = targetY = 0;
    }

    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    document.addEventListener("visibilitychange", syncMotion);
    reduced.addEventListener("change", syncMotion);
    window.addEventListener("pointermove", aim);
    document.documentElement.addEventListener("pointerleave", center);
    resize();
    syncMotion();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncMotion);
      reduced.removeEventListener("change", syncMotion);
      window.removeEventListener("pointermove", aim);
      document.documentElement.removeEventListener("pointerleave", center);
    };
  }, []);

  return (
    <div className="vm-title-backdrop" aria-hidden="true">
      <div ref={art} className="vm-title-painting" />
      <div ref={haze} className="vm-title-haze" />
      <div className="vm-title-scrim" />
      <canvas ref={canvas} className="vm-title-embers" />
    </div>
  );
}

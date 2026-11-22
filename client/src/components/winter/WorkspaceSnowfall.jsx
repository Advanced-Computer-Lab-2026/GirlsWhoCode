import { useEffect, useRef } from 'react';
import { useWinterMotion } from './winterMotion.js';

// Snow belongs to the illustrated *room*, not to any timetable or form.
// A few legible hand-drawn crystals give the scene character, while smaller
// particles supply depth. Sprites are drawn once and reused by one canvas.
const SNOW_LAYERS = [
  { count: 19, size: [1, 2.2], speed: [7, 15], opacity: [0.28, 0.55], crystalChance: 0 },
  { count: 14, size: [10, 16], speed: [13, 24], opacity: [0.57, 0.79], crystalChance: 0.85 },
  { count: 6, size: [17, 24], speed: [19, 30], opacity: [0.64, 0.87], crystalChance: 1 },
];
const random = (a, b) => a + Math.random() * (b - a);

// An imperfect six-arm crystal, not a stock snowflake icon. Draw at 3x
// resolution and downsample during animation for crisp, soft edges.
function crystalSprite(kind, ink, paper) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.translate(48, 48);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  function trace() {
    for (let arm = 0; arm < 6; arm += 1) {
      ctx.save();
      ctx.rotate((Math.PI * arm) / 3);
      const length = kind === 0 ? 28 : 32;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -length);
      const forks = kind === 0 ? [0.53, 0.76] : [0.36, 0.61, 0.82];
      for (const [i, point] of forks.entries()) {
        const y = -length * point;
        const spread = 6.5 - i * 1.05;
        ctx.moveTo(-spread, y - spread * 0.65);
        ctx.lineTo(0, y);
        ctx.lineTo(spread, y - spread * 0.65);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  // A fine slate outline maintains readability against cream paper and snow.
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.7;
  trace();
  ctx.strokeStyle = paper;
  ctx.lineWidth = 2.9;
  trace();
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = paper;
  ctx.fill();
  return canvas;
}

function makeFlake(layer, width, height) {
  const crystal = Math.random() < layer.crystalChance;
  return {
    crystal,
    sprite: Math.random() < 0.5 ? 0 : 1,
    x: random(0, width),
    y: random(0, height),
    size: random(...layer.size),
    speed: random(...layer.speed),
    opacity: random(...layer.opacity),
    drift: random(-5.5, 5.5),
    phase: random(0, Math.PI * 2),
    angle: random(0, Math.PI * 2),
    spin: random(-0.10, 0.10),
  };
}

export default function WorkspaceSnowfall() {
  const canvasRef = useRef(null);
  const [paused] = useWinterMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || paused) {
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      return undefined;
    }
    const parent = canvas.parentElement;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context || !parent) return undefined;
    const tokens = getComputedStyle(canvas);
    const ink = tokens.getPropertyValue('--winter-crystal-ink').trim();
    const paper = tokens.getPropertyValue('--winter-crystal-paper').trim();
    const sprites = [crystalSprite(0, ink, paper), crystalSprite(1, ink, paper)];
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 1;
    let height = 1;
    let flakes = [];
    let frameId;
    let lastFrame;
    let running = false;

    const resize = () => {
      const bounds = parent.getBoundingClientRect();
      width = Math.max(1, Math.round(bounds.width));
      height = Math.max(1, Math.round(bounds.height));
      // Avoid expensive high-DPI full-page canvases.
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.ceil(width * dpr);
      canvas.height = Math.ceil(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = SNOW_LAYERS.flatMap((layer) =>
        Array.from({ length: Math.max(1, Math.round(layer.count * width / 1500)) }, () =>
          makeFlake(layer, width, height),
        ),
      );
    };

    const paint = (timestamp) => {
      frameId = window.requestAnimationFrame(paint);
      if (!running) return;
      // 30fps is ample for slow ambient snow and avoids unnecessary drawing.
      if (lastFrame != null && timestamp - lastFrame < 30) return;
      const dt = lastFrame == null ? 0 : Math.min((timestamp - lastFrame) / 1000, 0.06);
      lastFrame = timestamp;
      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.y += flake.speed * dt;
        flake.phase += dt * 0.7;
        flake.x += (flake.drift + Math.sin(flake.phase) * 3) * dt;
        if (flake.y > height + 20) {
          flake.y = -20;
          flake.x = random(0, width);
        }
        if (flake.x < -20) flake.x = width + 20;
        if (flake.x > width + 20) flake.x = -20;
        context.globalAlpha = flake.opacity;
        if (flake.crystal) {
          const sprite = sprites[flake.sprite];
          if (!sprite) continue;
          flake.angle += flake.spin * dt;
          context.save();
          context.translate(flake.x, flake.y);
          context.rotate(flake.angle);
          context.drawImage(sprite, -flake.size / 2, -flake.size / 2, flake.size, flake.size);
          context.restore();
        } else {
          context.beginPath();
          context.arc(flake.x, flake.y, flake.size / 2, 0, Math.PI * 2);
          context.fillStyle = paper;
          context.fill();
        }
      }
      context.globalAlpha = 1;
    };

    const updateActivity = () => {
      const active = !document.hidden && !media.matches;
      if (active && !running) {
        running = true;
        lastFrame = undefined;
        frameId = window.requestAnimationFrame(paint);
      } else if (!active && running) {
        running = false;
        if (frameId != null) window.cancelAnimationFrame(frameId);
        frameId = undefined;
        context.clearRect(0, 0, width, height);
      }
    };
    const observer = new ResizeObserver(resize);
    resize();
    observer.observe(parent);
    document.addEventListener('visibilitychange', updateActivity);
    media.addEventListener('change', updateActivity);
    updateActivity();
    return () => {
      running = false;
      observer.disconnect();
      document.removeEventListener('visibilitychange', updateActivity);
      media.removeEventListener('change', updateActivity);
      if (frameId != null) window.cancelAnimationFrame(frameId);
      context.clearRect(0, 0, width, height);
    };
  }, [paused]);

  return <canvas ref={canvasRef} className="winter-workspace-snow" aria-hidden="true" />;
}

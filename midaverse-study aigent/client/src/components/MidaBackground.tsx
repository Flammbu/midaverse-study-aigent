import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  depth: number;
  size: number;
  alpha: number;
  direction: 1 | -1;
  twinkleSpeed: number;
  driftSpeed: number;
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  alpha: number;
}

interface MidaBackgroundProps {
  accent: string;
  darkMode: boolean;
}

function toRgb(color: string): [number, number, number] {
  const match = color.trim().match(/^#?([\da-f]{6})$/i);
  if (!match) return [212, 172, 87];
  return [
    Number.parseInt(match[1].slice(0, 2), 16),
    Number.parseInt(match[1].slice(2, 4), 16),
    Number.parseInt(match[1].slice(4, 6), 16),
  ];
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export default function MidaBackground({ accent, darkMode }: MidaBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointerQuery = window.matchMedia("(pointer: fine)");
    const accentRgb = toRgb(accent);
    const violetRgb: [number, number, number] = [99, 102, 241];
    const whiteRgb: [number, number, number] = [255, 255, 255];
    const stars: Star[] = [];
    const shootingStars: ShootingStar[] = [];
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, active: false };

    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let frameId = 0;
    let lastFrameTime = 0;
    let nextShootingStarAt = 0;

    const createStars = () => {
      const count = width <= 680 ? 68 : 142;
      const palette = [whiteRgb, accentRgb, violetRgb, accentRgb];
      stars.length = 0;
      for (let index = 0; index < count; index += 1) {
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          depth: Math.random() * 1.5 + 0.5,
          size: Math.random() * 1.45 + 0.45,
          alpha: Math.random() * 0.65 + 0.25,
          direction: Math.random() > 0.5 ? 1 : -1,
          twinkleSpeed: Math.random() * 0.48 + 0.12,
          driftSpeed: Math.random() * 7 + 2,
          color: rgba(palette[Math.floor(Math.random() * palette.length)], 1),
        });
      }
    };

    const spawnShootingStar = () => {
      shootingStars.push({
        x: width * (0.2 + Math.random() * 0.8),
        y: Math.random() * height * 0.32,
        vx: -(320 + Math.random() * 260),
        vy: 130 + Math.random() * 150,
        length: 70 + Math.random() * 90,
        alpha: 0.8,
      });
    };

    const draw = (deltaMs: number, animate: boolean, time: number) => {
      if (width <= 0 || height <= 0) return;
      const seconds = Math.min(deltaMs, 60) / 1000;
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        const easing = Math.min(0.18, seconds * 5.2);
        pointer.x += (pointer.targetX - pointer.x) * easing;
        pointer.y += (pointer.targetY - pointer.y) * easing;
      }

      const parallaxX = animate ? (pointer.x - width / 2) : 0;
      const parallaxY = animate ? (pointer.y - height / 2) : 0;
      const glowStrength = darkMode ? 1 : 0.45;
      const glowRadius = Math.max(width, height) * 0.72;

      const goldX = width * 0.72 + parallaxX * 0.025;
      const goldY = height * 0.25 + parallaxY * 0.025;
      const goldGlow = ctx.createRadialGradient(goldX, goldY, 8, goldX, goldY, glowRadius);
      goldGlow.addColorStop(0, rgba(accentRgb, 0.13 * glowStrength));
      goldGlow.addColorStop(0.46, rgba(accentRgb, 0.045 * glowStrength));
      goldGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = goldGlow;
      ctx.fillRect(0, 0, width, height);

      const violetX = width * 0.2 - parallaxX * 0.018;
      const violetY = height * 0.76 - parallaxY * 0.018;
      const violetGlow = ctx.createRadialGradient(violetX, violetY, 8, violetX, violetY, glowRadius * 0.92);
      violetGlow.addColorStop(0, rgba(violetRgb, 0.09 * glowStrength));
      violetGlow.addColorStop(0.5, rgba(violetRgb, 0.032 * glowStrength));
      violetGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = violetGlow;
      ctx.fillRect(0, 0, width, height);

      let connectedStars = 0;
      for (const star of stars) {
        if (animate) {
          star.y -= star.driftSpeed * star.depth * seconds;
          if (star.y < -2) star.y = height + 2;
          star.alpha += star.twinkleSpeed * seconds * star.direction;
          if (star.alpha >= 0.95 || star.alpha <= 0.18) star.direction = star.direction === 1 ? -1 : 1;
        }

        const x = (star.x + parallaxX * 0.012 * star.depth + width) % width;
        const y = (star.y + parallaxY * 0.012 * star.depth + height) % height;
        ctx.beginPath();
        ctx.arc(x, y, star.size, 0, Math.PI * 2);
        ctx.fillStyle = star.color;
        ctx.globalAlpha = star.alpha * (darkMode ? 0.72 : 0.38);
        ctx.fill();

        if (animate && finePointerQuery.matches && pointer.active && connectedStars < 22) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 142) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = rgba(accentRgb, (1 - distance / 142) * (darkMode ? 0.2 : 0.09));
            ctx.lineWidth = 0.8;
            ctx.globalAlpha = 1;
            ctx.stroke();
            connectedStars += 1;
          }
        }
      }
      ctx.globalAlpha = 1;

      if (animate && time >= nextShootingStarAt && shootingStars.length < 2) {
        spawnShootingStar();
        nextShootingStarAt = time + 6500 + Math.random() * 6500;
      }

      for (let index = shootingStars.length - 1; index >= 0; index -= 1) {
        const meteor = shootingStars[index];
        if (animate) {
          meteor.x += meteor.vx * seconds;
          meteor.y += meteor.vy * seconds;
          meteor.alpha -= seconds * 0.32;
        }
        if (meteor.alpha <= 0 || meteor.x < -meteor.length || meteor.y > height + meteor.length) {
          shootingStars.splice(index, 1);
          continue;
        }

        const speed = Math.hypot(meteor.vx, meteor.vy) || 1;
        const tailX = meteor.x - (meteor.vx / speed) * meteor.length;
        const tailY = meteor.y - (meteor.vy / speed) * meteor.length;
        const trail = ctx.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
        trail.addColorStop(0, "rgba(255, 255, 255, 0)");
        trail.addColorStop(1, rgba(accentRgb, meteor.alpha));
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(meteor.x, meteor.y);
        ctx.strokeStyle = trail;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      pointer.x = pointer.targetX = width / 2;
      pointer.y = pointer.targetY = height / 2;
      createStars();
      shootingStars.length = 0;
      nextShootingStarAt = performance.now() + 1800;
      draw(0, false, performance.now());
    };

    const render = (time: number) => {
      if (document.hidden || motionQuery.matches) {
        frameId = 0;
        return;
      }
      if (time - lastFrameTime >= 1000 / 30) {
        const delta = lastFrameTime === 0 ? 1000 / 30 : time - lastFrameTime;
        lastFrameTime = time;
        draw(delta, true, time);
      }
      frameId = window.requestAnimationFrame(render);
    };

    const start = () => {
      if (motionQuery.matches || document.hidden) {
        if (frameId) window.cancelAnimationFrame(frameId);
        frameId = 0;
        draw(0, false, performance.now());
        return;
      }
      if (!frameId) {
        lastFrameTime = 0;
        frameId = window.requestAnimationFrame(render);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!finePointerQuery.matches || event.pointerType === "touch") return;
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      pointer.active = true;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (frameId) window.cancelAnimationFrame(frameId);
        frameId = 0;
      } else {
        start();
      }
    };

    resize();
    start();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    motionQuery.addEventListener("change", start);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      motionQuery.removeEventListener("change", start);
    };
  }, [accent, darkMode]);

  return (
    <div className="mida-cosmic-background" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}

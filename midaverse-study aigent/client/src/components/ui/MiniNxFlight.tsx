import { useEffect, useRef } from "react";
import "./mini-nx-loader.css";
import "./mini-nx-flight.css";
import "./site-background.css";

function MiniNxCharacter() {
  return (
    <span className="mini-nx-flight-character" aria-hidden="true">
      <span className="mini-nx-loader-bot">
        <span className="mini-nx-loader-ring" />
        <span className="mini-nx-loader-body">
          <span className="mini-nx-loader-eyes">
            <span className="mini-nx-loader-eye mini-nx-loader-eye-left" />
            <span className="mini-nx-loader-eye mini-nx-loader-eye-right" />
          </span>
        </span>
      </span>
    </span>
  );
}

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
const STUDY_KEY = "midaverse-study-dashboard-v1";

export default function MiniNxFlight() {
  const pathRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    let stopped = false;
    let evading = false;
    let animation: Animation | null = null;
    let currentTransform = "translate3d(0px, 0px, 0) rotate(-12deg) scale(1)";

    const flyAgain = () => {
      if (stopped || evading) return;
      const maxX = Math.max(0, window.innerWidth - path.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - path.offsetHeight);
      const frames: Keyframe[] = [{ transform: currentTransform, offset: 0 }];
      for (let step = 1; step <= 6; step += 1) {
        const x = randomBetween(0, maxX).toFixed(0);
        const y = randomBetween(0, maxY).toFixed(0);
        currentTransform = `translate3d(${x}px, ${y}px, 0) rotate(${randomBetween(-420, 420).toFixed(0)}deg) scale(${randomBetween(0.82, 1.18).toFixed(2)})`;
        frames.push({
          transform: currentTransform,
          offset: step / 6,
          easing: step % 2 ? "cubic-bezier(.16, 1.45, .48, .96)" : "cubic-bezier(.62, -.35, .84, .4)",
        });
      }

      animation = path.animate(frames, { duration: randomBetween(5400, 6500), fill: "forwards", easing: "linear" });
      animation.onfinish = () => {
        if (stopped || evading) return;
        path.style.transform = currentTransform;
        animation?.cancel();
        flyAgain();
      };
    };

    const escapePointer = (pointerX: number, pointerY: number) => {
      if (stopped || evading) return;
      const rect = path.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const distance = Math.hypot(pointerX - centerX, pointerY - centerY);
      if (distance > 112) return;

      evading = true;
      const maxX = Math.max(0, window.innerWidth - path.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - path.offsetHeight);
      const awayAngle = distance > 1 ? Math.atan2(centerY - pointerY, centerX - pointerX) : randomBetween(0, Math.PI * 2);
      const jumpAngle = awayAngle + randomBetween(-0.55, 0.55);
      const jumpDistance = randomBetween(140, 220);
      const targetCenterX = Math.min(maxX - path.offsetWidth / 2, Math.max(path.offsetWidth / 2, centerX + Math.cos(jumpAngle) * jumpDistance));
      const targetCenterY = Math.min(maxY - path.offsetHeight / 2, Math.max(path.offsetHeight / 2, centerY + Math.sin(jumpAngle) * jumpDistance));
      const targetX = Math.min(maxX, Math.max(0, targetCenterX - path.offsetWidth / 2));
      const targetY = Math.min(maxY, Math.max(0, targetCenterY - path.offsetHeight / 2));
      const target = `translate3d(${targetX.toFixed(0)}px, ${targetY.toFixed(0)}px, 0) rotate(${randomBetween(-28, 28).toFixed(0)}deg) scale(1.08)`;
      const from = getComputedStyle(path).transform === "none" ? currentTransform : getComputedStyle(path).transform;
      animation?.cancel();
      animation = path.animate([{ transform: from }, { transform: target }], {
        duration: 260,
        fill: "forwards",
        easing: "cubic-bezier(.2, .9, .3, 1)",
      });
      animation.onfinish = () => {
        if (stopped) return;
        path.style.transform = target;
        currentTransform = target;
        evading = false;
        flyAgain();
      };
    };

    const onPointerMove = (event: PointerEvent) => escapePointer(event.clientX, event.clientY);
    const onPointerDown = (event: PointerEvent) => {
      const rect = path.getBoundingClientRect();
      if (event.clientX < rect.left - 8 || event.clientX > rect.right + 8 || event.clientY < rect.top - 8 || event.clientY > rect.bottom + 8) return;
      try {
        const current = JSON.parse(localStorage.getItem(STUDY_KEY) || "{}") as Record<string, unknown>;
        const gold = Math.max(0, Number(current.gold) || 0) + 5;
        const updated = { ...current, gold };
        localStorage.setItem(STUDY_KEY, JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("midaverse-study-state-update", { detail: updated }));
      } catch { /* XP is kept local; ignore storage failures without interrupting navigation. */ }
      escapePointer(event.clientX, event.clientY);
    };
    const onResize = () => {
      if (!evading) {
        animation?.cancel();
        path.style.transform = currentTransform;
        flyAgain();
      }
    };

    flyAgain();
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    const stopForReducedMotion = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      stopped = true;
      animation?.cancel();
    };
    reducedMotion.addEventListener("change", stopForReducedMotion);

    return () => {
      stopped = true;
      animation?.cancel();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onResize);
      reducedMotion.removeEventListener("change", stopForReducedMotion);
    };
  }, []);

  return (
    <div className="mini-nx-flight-layer" aria-hidden="true">
      <span ref={pathRef} className="mini-nx-flight-path mini-nx-flight-path-one"><MiniNxCharacter /></span>
    </div>
  );
}

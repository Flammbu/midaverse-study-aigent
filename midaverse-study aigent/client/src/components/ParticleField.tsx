import { useMemo } from "react";

/** Quiet ambient particles: deterministic, pointer-safe, and static when reduced motion is preferred. */
export function ParticleField() {
  const particles = useMemo(() => Array.from({ length: 20 }, (_, index) => ({
    left: `${(index * 37 + 11) % 100}%`,
    top: `${(index * 61 + 7) % 100}%`,
    size: `${2 + (index % 4)}px`,
    delay: `${(index % 10) * -3.6}s`,
    duration: `${42 + (index % 6) * 7}s`,
    drift: `${(index % 2 ? 1 : -1) * (22 + (index % 4) * 6)}px`,
    lift: `${(index % 3 ? -1 : 1) * (16 + (index % 3) * 6)}px`,
  })), []);

  return (
    <div className="mida-particles" aria-hidden="true">
      {particles.map((particle, index) => (
        <i key={index} style={{
          left: particle.left,
          top: particle.top,
          width: particle.size,
          height: particle.size,
          animationDelay: particle.delay,
          animationDuration: particle.duration,
          "--particle-drift": particle.drift,
          "--particle-lift": particle.lift,
        } as React.CSSProperties} />
      ))}
    </div>
  );
}

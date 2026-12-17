'use client';

import React, { useEffect, useRef } from 'react';

interface DriftStar {
  x: number;
  y: number;
  z: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  hue: 'ivory' | 'amber' | 'slate';
}

const LIGHT_THEMES = new Set(['steel-light', 'rose-light', 'rose', 'porcelain', 'swiss', 'paper']);

export const AmbientConstellationCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () =>
      mq.matches || document.documentElement.getAttribute('data-motion') === 'reduced';
    const isLightTheme = () =>
      LIGHT_THEMES.has(document.documentElement.getAttribute('data-theme') ?? '');

    let width = 0;
    let height = 0;
    let stars: DriftStar[] = [];
    let raf = 0;
    let lastDrawTime = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

    const initStars = () => {
      const area = Math.max(1, width * height);
      const count = Math.max(22, Math.min(54, Math.round(area / 28000)));
      stars = Array.from({ length: count }, (_, idx) => {
        const z = 0.25 + Math.random() * 0.75;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.04 + Math.random() * 0.08) * z;
        const hue: DriftStar['hue'] = idx % 5 === 0 ? 'amber' : idx % 7 === 0 ? 'slate' : 'ivory';
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          z,
          r: 0.45 + z * 0.95,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          phase: Math.random() * Math.PI * 2,
          hue,
        };
      });
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (width === 0 || height === 0) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initStars();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (width === 0 || height === 0) return;
      const rect = canvas.getBoundingClientRect();
      mouse.tx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
      mouse.ty = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));
    };

    const draw = (time: number) => {
      const reduced = isReduced();
      if (!reduced && time - lastDrawTime < 34) {
        raf = requestAnimationFrame(draw);
        return;
      }
      lastDrawTime = time;

      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;

      ctx.clearRect(0, 0, width, height);
      const light = isLightTheme();
      const luminousNodes: { x: number; y: number }[] = [];

      for (const s of stars) {
        if (!reduced) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -12) s.x = width + 12;
          if (s.x > width + 12) s.x = -12;
          if (s.y < -12) s.y = height + 12;
          if (s.y > height + 12) s.y = -12;
        }

        const px = s.x - mouse.x * 16 * s.z;
        const py = s.y - mouse.y * 16 * s.z;
        const twinkle = reduced ? 0.72 : 0.48 + 0.52 * Math.sin(s.phase + time * 0.00055 * s.z);
        const alphaScale = light ? 0.11 : 0.28;
        const a = Math.max(0.04, twinkle * alphaScale * s.z);

        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);

        if (s.hue === 'amber') {
          ctx.fillStyle = light
            ? `rgba(176, 122, 28, ${a})`
            : `rgba(200, 155, 110, ${Math.min(0.4, a * 1.25)})`;
        } else if (s.hue === 'slate') {
          ctx.fillStyle = light
            ? `rgba(36, 122, 209, ${a * 0.8})`
            : `rgba(110, 133, 163, ${a})`;
        } else {
          ctx.fillStyle = light
            ? `rgba(21, 22, 26, ${a * 0.65})`
            : `rgba(244, 241, 234, ${a * 0.85})`;
        }
        ctx.fill();

        if (s.z > 0.68) {
          luminousNodes.push({ x: px, y: py });
        }
      }

      ctx.lineWidth = 0.6;
      for (let i = 0; i < luminousNodes.length; i += 1) {
        for (let j = i + 1; j < luminousNodes.length; j += 1) {
          const dx = luminousNodes[i].x - luminousNodes[j].x;
          const dy = luminousNodes[i].y - luminousNodes[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 120) {
            const lineAlpha = (1 - dist / 120) * (light ? 0.04 : 0.075);
            ctx.strokeStyle = light
              ? `rgba(176, 122, 28, ${lineAlpha})`
              : `rgba(200, 155, 110, ${lineAlpha})`;
            ctx.beginPath();
            ctx.moveTo(luminousNodes[i].x, luminousNodes[i].y);
            ctx.lineTo(luminousNodes[j].x, luminousNodes[j].y);
            ctx.stroke();
          }
        }
      }

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    raf = requestAnimationFrame(draw);

    const onMotionChange = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    mq.addEventListener('change', onMotionChange);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      mq.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Whisper-quiet breathing radial orbs inspired by VoiceOrb */}
      <div
        className="oryn-orb-breathe absolute -top-28 right-[-8%] h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, color-mix(in oklab, var(--accent-primary) 11%, transparent) 0%, transparent 68%)',
        }}
      />
      <div
        className="oryn-orb-breathe absolute -bottom-32 left-[8%] h-[360px] w-[360px] rounded-full blur-3xl"
        style={{
          animationDelay: '4s',
          background:
            'radial-gradient(circle, color-mix(in oklab, var(--entity-student) 7%, transparent) 0%, transparent 70%)',
        }}
      />
      <canvas ref={canvasRef} className="h-full w-full block opacity-90" />
    </div>
  );
};

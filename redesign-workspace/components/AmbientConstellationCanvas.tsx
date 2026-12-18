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

interface RippleWave {
  x: number;
  y: number;
  r: number;
  alpha: number;
  tone: 'amber' | 'sage' | 'ivory';
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  tone: 'amber' | 'sage' | 'ivory';
}

export interface CanvasRippleDetail {
  x: number;
  y: number;
  tone?: 'amber' | 'sage' | 'ivory';
  burst?: boolean;
}

const RIPPLE_EVENT = 'oryn:canvas-ripple';
const LIGHT_THEMES = new Set(['steel-light', 'rose-light', 'rose', 'porcelain', 'swiss', 'paper']);

export function dispatchCanvasRipple(detail: CanvasRippleDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<CanvasRippleDetail>(RIPPLE_EVENT, { detail }));
}

function toneRgb(tone: 'amber' | 'sage' | 'ivory', light: boolean): string {
  if (tone === 'sage') return light ? '52, 130, 88' : '107, 158, 126';
  if (tone === 'ivory') return light ? '40, 42, 48' : '244, 241, 234';
  return light ? '176, 122, 28' : '200, 155, 110';
}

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
    let ripples: RippleWave[] = [];
    let bursts: BurstParticle[] = [];
    let raf = 0;
    let lastDrawTime = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, clientX: -9999, clientY: -9999, active: false };

    const initStars = () => {
      const area = Math.max(1, width * height);
      const count = Math.max(28, Math.min(72, Math.round(area / 22000)));
      stars = Array.from({ length: count }, (_, idx) => {
        const z = 0.25 + Math.random() * 0.75;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.04 + Math.random() * 0.08) * z;
        const hue: DriftStar['hue'] = idx % 5 === 0 ? 'amber' : idx % 7 === 0 ? 'slate' : 'ivory';
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          z,
          r: 0.45 + z * 1.0,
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
      mouse.clientX = e.clientX - rect.left;
      mouse.clientY = e.clientY - rect.top;
      mouse.active = true;
      mouse.tx = Math.max(-0.5, Math.min(0.5, mouse.clientX / rect.width - 0.5));
      mouse.ty = Math.max(-0.5, Math.min(0.5, mouse.clientY / rect.height - 0.5));
    };

    const onRipple = (event: Event) => {
      if (isReduced()) return;
      const custom = event as CustomEvent<CanvasRippleDetail>;
      const detail = custom.detail;
      if (!detail) return;
      const rect = canvas.getBoundingClientRect();
      const rx = detail.x - rect.left;
      const ry = detail.y - rect.top;
      const tone = detail.tone ?? 'amber';

      ripples.push({ x: rx, y: ry, r: 10, alpha: 0.55, tone });

      if (detail.burst) {
        for (let i = 0; i < 12; i += 1) {
          const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
          const spd = 1.1 + Math.random() * 1.9;
          bursts.push({
            x: rx,
            y: ry,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            r: 1.1 + Math.random() * 1.3,
            alpha: 0.85,
            tone: i % 3 === 0 ? 'ivory' : tone,
          });
        }
      }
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

      // Subtle cursor gravity halo
      if (mouse.active && !reduced && mouse.clientX >= 0 && mouse.clientY >= 0) {
        const grad = ctx.createRadialGradient(
          mouse.clientX,
          mouse.clientY,
          0,
          mouse.clientX,
          mouse.clientY,
          140,
        );
        grad.addColorStop(0, light ? 'rgba(176, 122, 28, 0.04)' : 'rgba(200, 155, 110, 0.06)');
        grad.addColorStop(1, 'rgba(200, 155, 110, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.clientX, mouse.clientY, 140, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const s of stars) {
        if (!reduced) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -12) s.x = width + 12;
          if (s.x > width + 12) s.x = -12;
          if (s.y < -12) s.y = height + 12;
          if (s.y > height + 12) s.y = -12;
        }

        let px = s.x - mouse.x * 16 * s.z;
        let py = s.y - mouse.y * 16 * s.z;

        // Gentle cursor repulsion/deflection
        if (mouse.active && !reduced) {
          const dx = px - mouse.clientX;
          const dy = py - mouse.clientY;
          const d = Math.hypot(dx, dy);
          if (d > 2 && d < 120) {
            const push = ((120 - d) / 120) * 10 * s.z;
            px += (dx / d) * push;
            py += (dy / d) * push;
          }
        }

        const twinkle = reduced ? 0.72 : 0.48 + 0.52 * Math.sin(s.phase + time * 0.00055 * s.z);
        const alphaScale = light ? 0.12 : 0.32;
        const a = Math.max(0.05, twinkle * alphaScale * s.z);

        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);

        if (s.hue === 'amber') {
          ctx.fillStyle = light
            ? `rgba(176, 122, 28, ${a})`
            : `rgba(200, 155, 110, ${Math.min(0.45, a * 1.25)})`;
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
          if (dist < 126) {
            const lineAlpha = (1 - dist / 126) * (light ? 0.045 : 0.085);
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

      // Draw expanding shockwave ripples
      if (ripples.length > 0) {
        const nextRipples: RippleWave[] = [];
        for (const w of ripples) {
          w.r += 3.2;
          w.alpha *= 0.92;
          if (w.alpha > 0.025) {
            ctx.strokeStyle = `rgba(${toneRgb(w.tone, light)}, ${w.alpha})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
            ctx.stroke();
            nextRipples.push(w);
          }
        }
        ripples = nextRipples;
      }

      // Draw burst particles
      if (bursts.length > 0) {
        const nextBursts: BurstParticle[] = [];
        for (const p of bursts) {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.alpha *= 0.91;
          if (p.alpha > 0.04) {
            ctx.fillStyle = `rgba(${toneRgb(p.tone, light)}, ${p.alpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            nextBursts.push(p);
          }
        }
        bursts = nextBursts;
      }

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener(RIPPLE_EVENT, onRipple);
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
      window.removeEventListener(RIPPLE_EVENT, onRipple);
      mq.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <div
        className="oryn-orb-breathe absolute -top-28 right-[-8%] h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, color-mix(in oklab, var(--accent-primary) 12%, transparent) 0%, transparent 68%)',
        }}
      />
      <div
        className="oryn-orb-breathe absolute -bottom-32 left-[8%] h-[360px] w-[360px] rounded-full blur-3xl"
        style={{
          animationDelay: '4s',
          background:
            'radial-gradient(circle, color-mix(in oklab, var(--entity-student) 8%, transparent) 0%, transparent 70%)',
        }}
      />
      <canvas ref={canvasRef} className="h-full w-full block opacity-95" />
    </div>
  );
};

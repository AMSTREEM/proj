'use client';

import React, { useEffect, useRef } from 'react';

interface DriftStar {
  x: number;
  y: number;
  z: number;
  layer: 0 | 1 | 2;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  hue: 'ivory' | 'amber' | 'slate';
}

interface CosmicDust {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  hue: 'amber' | 'slate';
}

interface RippleWave {
  x: number;
  y: number;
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
const LIGHT_THEMES = new Set([
  'warm-alabaster',
  'steel-light',
  'rose-light',
  'rose',
  'porcelain',
  'swiss',
  'paper',
]);

export function dispatchCanvasRipple(detail: CanvasRippleDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<CanvasRippleDetail>(RIPPLE_EVENT, { detail }));
}

function toneRgb(tone: 'amber' | 'sage' | 'ivory', light: boolean): string {
  if (tone === 'sage') return light ? '94, 140, 113' : '94, 140, 113';
  if (tone === 'ivory') return light ? '24, 24, 26' : '242, 239, 233';
  return light ? '140, 88, 58' : '197, 155, 109';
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
    let dust: CosmicDust[] = [];
    let ripples: RippleWave[] = [];
    let raf = 0;
    let lastDrawTime = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, clientX: -9999, clientY: -9999, active: false };

    const initStars = () => {
      const area = Math.max(1, width * height);
      const count = Math.max(36, Math.min(82, Math.round(area / 18500)));
      stars = Array.from({ length: count }, (_, idx) => {
        const layer = (idx % 3) as 0 | 1 | 2;
        const z = layer === 0 ? 0.3 : layer === 1 ? 0.62 : 0.96;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.03 + Math.random() * 0.06) * z;
        const hue: DriftStar['hue'] = idx % 5 === 0 ? 'amber' : idx % 7 === 0 ? 'slate' : 'ivory';
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          z,
          layer,
          r: 0.4 + z * 0.95,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          phase: Math.random() * Math.PI * 2,
          hue,
        };
      });

      const dustCount = Math.max(4, Math.min(10, Math.round(area / 145000)));
      dust = Array.from({ length: dustCount }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 42 + Math.random() * 64,
        vx: (Math.random() - 0.5) * 0.1,
        vy: (Math.random() - 0.5) * 0.08,
        alpha: 0.012 + Math.random() * 0.012,
        hue: idx % 2 === 0 ? 'amber' : 'slate',
      }));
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

      ripples.push({ x: rx, y: ry, r: 8, alpha: 0.34, tone });
    };

    const draw = (time: number) => {
      const reduced = isReduced();
      if (!reduced && time - lastDrawTime < 16) {
        raf = requestAnimationFrame(draw);
        return;
      }
      lastDrawTime = time;

      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;

      ctx.clearRect(0, 0, width, height);
      const light = isLightTheme();
      const luminousNodes: { x: number; y: number }[] = [];

      // Layer 0: Subtle ambient atmospheric gradients
      for (const d of dust) {
        if (!reduced) {
          d.x += d.vx;
          d.y += d.vy;
          if (d.x < -d.r) d.x = width + d.r;
          if (d.x > width + d.r) d.x = -d.r;
          if (d.y < -d.r) d.y = height + d.r;
          if (d.y > height + d.r) d.y = -d.r;
        }
        const grad = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
        const rgb = d.hue === 'amber' ? (light ? '140, 88, 58' : '197, 155, 109') : '107, 140, 174';
        grad.addColorStop(0, `rgba(${rgb}, ${light ? d.alpha * 0.35 : d.alpha})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle cursor radial awareness
      if (mouse.active && !reduced && mouse.clientX >= 0 && mouse.clientY >= 0) {
        const rgb = light ? '140, 88, 58' : '197, 155, 109';
        const grad = ctx.createRadialGradient(
          mouse.clientX,
          mouse.clientY,
          0,
          mouse.clientX,
          mouse.clientY,
          150,
        );
        grad.addColorStop(0, `rgba(${rgb}, ${light ? '0.03' : '0.05'})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.clientX, mouse.clientY, 150, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3-Layer parallax starfield
      for (const s of stars) {
        if (!reduced) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -12) s.x = width + 12;
          if (s.x > width + 12) s.x = -12;
          if (s.y < -12) s.y = height + 12;
          if (s.y > height + 12) s.y = -12;
        }

        const parallaxScale = s.layer === 0 ? 6 : s.layer === 1 ? 14 : 24;
        let px = s.x - mouse.x * parallaxScale;
        let py = s.y - mouse.y * parallaxScale;

        // Gentle cursor magnetic deflection
        if (mouse.active && !reduced) {
          const dx = px - mouse.clientX;
          const dy = py - mouse.clientY;
          const d = Math.hypot(dx, dy);
          if (d > 2 && d < 120) {
            const push = ((120 - d) / 120) * 9 * s.z;
            px += (dx / d) * push;
            py += (dy / d) * push;
          }
        }

        const twinkle = reduced ? 0.65 : 0.48 + 0.42 * Math.sin(s.phase + time * 0.0005 * s.z);
        const alphaScale = light ? 0.16 : 0.28;
        const a = Math.max(0.04, twinkle * alphaScale * s.z);

        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);

        if (s.hue === 'amber') {
          ctx.fillStyle = light
            ? `rgba(140, 88, 58, ${a})`
            : `rgba(197, 155, 109, ${Math.min(0.45, a * 1.25)})`;
        } else if (s.hue === 'slate') {
          ctx.fillStyle = light
            ? `rgba(107, 140, 174, ${a * 0.85})`
            : `rgba(107, 140, 174, ${a})`;
        } else {
          ctx.fillStyle = light
            ? `rgba(24, 24, 26, ${a * 0.6})`
            : `rgba(242, 239, 233, ${a * 0.82})`;
        }
        ctx.fill();

        if (s.layer === 2) {
          luminousNodes.push({ x: px, y: py });
        }
      }

      // Fine hairline connections among foreground stars
      ctx.lineWidth = 0.55;
      for (let i = 0; i < luminousNodes.length; i += 1) {
        for (let j = i + 1; j < luminousNodes.length; j += 1) {
          const dx = luminousNodes[i].x - luminousNodes[j].x;
          const dy = luminousNodes[i].y - luminousNodes[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 128) {
            const lineAlpha = (1 - dist / 128) * (light ? 0.04 : 0.075);
            ctx.strokeStyle = light
              ? `rgba(140, 88, 58, ${lineAlpha})`
              : `rgba(197, 155, 109, ${lineAlpha})`;
            ctx.beginPath();
            ctx.moveTo(luminousNodes[i].x, luminousNodes[i].y);
            ctx.lineTo(luminousNodes[j].x, luminousNodes[j].y);
            ctx.stroke();
          }
        }
      }

      // Restrained single confirmation ring
      if (ripples.length > 0) {
        const nextRipples: RippleWave[] = [];
        for (const w of ripples) {
          w.r += 2.8;
          w.alpha *= 0.91;
          if (w.alpha > 0.02) {
            ctx.strokeStyle = `rgba(${toneRgb(w.tone, light)}, ${w.alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
            ctx.stroke();
            nextRipples.push(w);
          }
        }
        ripples = nextRipples;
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
      <canvas ref={canvasRef} className="h-full w-full block opacity-25" />
    </div>
  );
};

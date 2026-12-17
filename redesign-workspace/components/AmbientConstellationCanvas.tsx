'use client';

import React, { useEffect, useRef } from 'react';

interface CosmicStar {
  x: number;
  y: number;
  z: number; // parallax depth layer: 0.2 (far) -> 1.0 (near)
  r: number;
  baseVx: number;
  baseVy: number;
  pushX: number;
  pushY: number;
  phase: number;
  hue: 'ivory' | 'amber' | 'slate';
}

interface LightMote {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  tone: 'amber' | 'slate';
}

interface CanvasRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  tone: 'amber' | 'sage' | 'ivory';
}

const LIGHT_THEMES = new Set(['steel-light', 'rose-light', 'rose', 'porcelain', 'swiss', 'paper']);

export function dispatchCanvasRipple(detail: {
  x: number;
  y: number;
  tone?: 'amber' | 'sage' | 'ivory';
}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('oryn:canvas-ripple', { detail }));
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
    let stars: CosmicStar[] = [];
    let motes: LightMote[] = [];
    let ripples: CanvasRipple[] = [];
    let raf = 0;
    let lastDrawTime = 0;

    const pointer = {
      px: -9999,
      py: -9999,
      nx: 0,
      ny: 0,
      targetNx: 0,
      targetNy: 0,
      active: false,
    };

    const initField = () => {
      const area = Math.max(1, width * height);
      const starCount = Math.max(40, Math.min(96, Math.round(area / 17000)));
      stars = Array.from({ length: starCount }, (_, idx) => {
        const layer = idx % 3;
        const z = layer === 0 ? 0.28 + Math.random() * 0.2 : layer === 1 ? 0.55 + Math.random() * 0.22 : 0.82 + Math.random() * 0.18;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.05 + Math.random() * 0.11) * z;
        const hue: CosmicStar['hue'] = idx % 5 === 0 ? 'amber' : idx % 7 === 0 ? 'slate' : 'ivory';
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          z,
          r: 0.45 + z * 1.05,
          baseVx: Math.cos(angle) * speed,
          baseVy: Math.sin(angle) * speed,
          pushX: 0,
          pushY: 0,
          phase: Math.random() * Math.PI * 2,
          hue,
        };
      });

      const moteCount = Math.max(6, Math.min(14, Math.round(area / 110000)));
      motes = Array.from({ length: moteCount }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 18 + Math.random() * 34,
        vy: -(0.08 + Math.random() * 0.12),
        vx: (Math.random() - 0.5) * 0.08,
        phase: Math.random() * Math.PI * 2,
        tone: idx % 3 === 0 ? 'slate' : 'amber',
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
      initField();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (width === 0 || height === 0) return;
      const rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      pointer.px = lx;
      pointer.py = ly;
      pointer.active = lx >= 0 && lx <= rect.width && ly >= 0 && ly <= rect.height;
      pointer.targetNx = Math.max(-0.5, Math.min(0.5, lx / rect.width - 0.5));
      pointer.targetNy = Math.max(-0.5, Math.min(0.5, ly / rect.height - 0.5));
    };

    const spawnRipple = (x: number, y: number, tone: CanvasRipple['tone'] = 'amber') => {
      if (isReduced()) return;
      ripples.push({ x, y, r: 6, maxR: 130, alpha: 0.42, tone });
      if (ripples.length > 8) ripples = ripples.slice(-8);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || width === 0 || height === 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, select, [role="button"]')) return;
      const rect = canvas.getBoundingClientRect();
      spawnRipple(e.clientX - rect.left, e.clientY - rect.top, 'amber');
    };

    const onCustomRipple = (e: Event) => {
      const custom = e as CustomEvent<{ x: number; y: number; tone?: CanvasRipple['tone'] }>;
      if (!custom.detail) return;
      const rect = canvas.getBoundingClientRect();
      spawnRipple(
        custom.detail.x - rect.left,
        custom.detail.y - rect.top,
        custom.detail.tone ?? 'amber',
      );
    };

    const draw = (time: number) => {
      const reduced = isReduced();
      if (!reduced && time - lastDrawTime < 26) {
        raf = requestAnimationFrame(draw);
        return;
      }
      lastDrawTime = time;

      pointer.nx += (pointer.targetNx - pointer.nx) * 0.05;
      pointer.ny += (pointer.targetNy - pointer.ny) * 0.05;

      ctx.clearRect(0, 0, width, height);
      const light = isLightTheme();

      // 1. Drifting luminous light motes
      for (const m of motes) {
        if (!reduced) {
          m.x += m.vx + Math.sin(time * 0.0004 + m.phase) * 0.05;
          m.y += m.vy;
          if (m.y < -m.r * 2) m.y = height + m.r * 2;
          if (m.x < -m.r * 2) m.x = width + m.r * 2;
          if (m.x > width + m.r * 2) m.x = -m.r * 2;
        }
        const mx = m.x - pointer.nx * 10;
        const my = m.y - pointer.ny * 10;
        const moteAlpha = (light ? 0.035 : 0.055) * (0.7 + 0.3 * Math.sin(time * 0.0007 + m.phase));
        const grad = ctx.createRadialGradient(mx, my, 0, mx, my, m.r);
        if (m.tone === 'amber') {
          grad.addColorStop(0, `rgba(200, 155, 110, ${moteAlpha})`);
        } else {
          grad.addColorStop(0, `rgba(110, 133, 163, ${moteAlpha})`);
        }
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Multi-depth parallax stars with cursor repulsion/gravity
      const luminousNodes: { x: number; y: number }[] = [];
      const fieldRadius = 150;

      for (const s of stars) {
        if (!reduced) {
          s.x += s.baseVx;
          s.y += s.baseVy;
          if (s.x < -14) s.x = width + 14;
          if (s.x > width + 14) s.x = -14;
          if (s.y < -14) s.y = height + 14;
          if (s.y > height + 14) s.y = -14;

          if (pointer.active) {
            const dx = s.x - pointer.px;
            const dy = s.y - pointer.py;
            const dist = Math.hypot(dx, dy);
            if (dist > 4 && dist < fieldRadius) {
              const force = ((1 - dist / fieldRadius) ** 2) * 1.45 * s.z;
              s.pushX += (dx / dist) * force;
              s.pushY += (dy / dist) * force;
            }
          }
          s.pushX *= 0.92;
          s.pushY *= 0.92;
        }

        const px = s.x + s.pushX - pointer.nx * 24 * s.z;
        const py = s.y + s.pushY - pointer.ny * 24 * s.z;
        const twinkle = reduced ? 0.72 : 0.45 + 0.55 * Math.sin(s.phase + time * 0.00075 * s.z);
        const alphaScale = light ? 0.14 : 0.36;
        const a = Math.max(0.05, twinkle * alphaScale * s.z);

        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);

        if (s.hue === 'amber') {
          ctx.fillStyle = light
            ? `rgba(176, 122, 28, ${a})`
            : `rgba(200, 155, 110, ${Math.min(0.55, a * 1.3)})`;
        } else if (s.hue === 'slate') {
          ctx.fillStyle = light
            ? `rgba(36, 122, 209, ${a * 0.85})`
            : `rgba(110, 133, 163, ${a})`;
        } else {
          ctx.fillStyle = light
            ? `rgba(21, 22, 26, ${a * 0.7})`
            : `rgba(244, 241, 234, ${a * 0.9})`;
        }
        ctx.fill();

        if (s.z > 0.74) {
          luminousNodes.push({ x: px, y: py });
        }
      }

      // 3. Faint constellation filaments between foreground stars
      ctx.lineWidth = 0.65;
      for (let i = 0; i < luminousNodes.length; i += 1) {
        for (let j = i + 1; j < luminousNodes.length; j += 1) {
          const dx = luminousNodes[i].x - luminousNodes[j].x;
          const dy = luminousNodes[i].y - luminousNodes[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 130) {
            const lineAlpha = (1 - dist / 130) * (light ? 0.045 : 0.085);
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

      // 4. Subtle pointer gravity halo & click ripples
      if (!reduced && pointer.active) {
        const halo = ctx.createRadialGradient(
          pointer.px,
          pointer.py,
          0,
          pointer.px,
          pointer.py,
          110,
        );
        halo.addColorStop(
          0,
          light ? 'rgba(15, 148, 140, 0.04)' : 'rgba(200, 155, 110, 0.065)',
        );
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(pointer.px, pointer.py, 110, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && ripples.length > 0) {
        const nextRipples: CanvasRipple[] = [];
        for (const rp of ripples) {
          rp.r += 3.2;
          rp.alpha *= 0.93;
          if (rp.alpha > 0.02 && rp.r < rp.maxR) {
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
            ctx.lineWidth = 1.1;
            ctx.strokeStyle =
              rp.tone === 'sage'
                ? `rgba(107, 158, 126, ${rp.alpha})`
                : rp.tone === 'ivory'
                  ? `rgba(244, 241, 234, ${rp.alpha})`
                  : `rgba(200, 155, 110, ${rp.alpha})`;
            ctx.stroke();
            nextRipples.push(rp);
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
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('oryn:canvas-ripple', onCustomRipple);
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
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('oryn:canvas-ripple', onCustomRipple);
      mq.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Whisper-quiet breathing cosmic nebula glows */}
      <div
        className="oryn-orb-breathe absolute -top-32 right-[4%] h-[480px] w-[480px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, color-mix(in oklab, var(--accent-primary) 13%, transparent) 0%, transparent 70%)',
        }}
      />
      <div
        className="oryn-orb-breathe absolute -bottom-36 left-[6%] h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          animationDelay: '4s',
          background:
            'radial-gradient(circle, color-mix(in oklab, var(--entity-student) 9%, transparent) 0%, transparent 72%)',
        }}
      />
      <canvas ref={canvasRef} className="h-full w-full block opacity-95" />
    </div>
  );
};

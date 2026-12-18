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

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  tone: 'amber' | 'sage' | 'ivory';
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
    let dust: CosmicDust[] = [];
    let meteors: ShootingStar[] = [];
    let ripples: RippleWave[] = [];
    let bursts: BurstParticle[] = [];
    let raf = 0;
    let lastDrawTime = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, clientX: -9999, clientY: -9999, active: false };

    const spawnMeteor = (
      tone: 'amber' | 'sage' | 'ivory' = 'amber',
      originX?: number,
      originY?: number,
    ) => {
      if (width <= 0 || height <= 0) return;
      const startX = originX ?? Math.random() * width * 0.75;
      const startY = originY ?? Math.random() * height * 0.45;
      const angle = (Math.PI / 180) * (18 + Math.random() * 24);
      const speed = 11 + Math.random() * 6;
      meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 28 + Math.random() * 14,
        tone,
      });
    };

    const initStars = () => {
      const area = Math.max(1, width * height);
      const count = Math.max(48, Math.min(110, Math.round(area / 14500)));
      stars = Array.from({ length: count }, (_, idx) => {
        const layer = (idx % 3) as 0 | 1 | 2;
        const z = layer === 0 ? 0.3 : layer === 1 ? 0.62 : 0.96;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.045 + Math.random() * 0.09) * z;
        const hue: DriftStar['hue'] = idx % 5 === 0 ? 'amber' : idx % 7 === 0 ? 'slate' : 'ivory';
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          z,
          layer,
          r: 0.4 + z * 1.15,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          phase: Math.random() * Math.PI * 2,
          hue,
        };
      });

      const dustCount = Math.max(8, Math.min(18, Math.round(area / 95000)));
      dust = Array.from({ length: dustCount }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 42 + Math.random() * 76,
        vx: (Math.random() - 0.5) * 0.16,
        vy: (Math.random() - 0.5) * 0.12,
        alpha: 0.018 + Math.random() * 0.022,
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

      ripples.push({ x: rx, y: ry, r: 10, alpha: 0.65, tone });

      if (detail.burst) {
        ripples.push({ x: rx, y: ry, r: 4, alpha: 0.45, tone: 'ivory' });
        for (let i = 0; i < 30; i += 1) {
          const angle = (i / 30) * Math.PI * 2 + Math.random() * 0.18;
          const spd = 1.4 + Math.random() * 2.8;
          bursts.push({
            x: rx,
            y: ry,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            r: 1.0 + Math.random() * 1.7,
            alpha: 0.92,
            tone: i % 3 === 0 ? 'ivory' : tone,
          });
        }
        spawnMeteor(tone);
      }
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

      // Layer 0: Drifting cosmic nebula dust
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
        const rgb = d.hue === 'amber' ? '200, 155, 110' : '110, 133, 163';
        grad.addColorStop(0, `rgba(${rgb}, ${light ? d.alpha * 0.45 : d.alpha})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle cursor gravity halo
      if (mouse.active && !reduced && mouse.clientX >= 0 && mouse.clientY >= 0) {
        const grad = ctx.createRadialGradient(
          mouse.clientX,
          mouse.clientY,
          0,
          mouse.clientX,
          mouse.clientY,
          170,
        );
        grad.addColorStop(0, light ? 'rgba(176, 122, 28, 0.045)' : 'rgba(200, 155, 110, 0.075)');
        grad.addColorStop(1, 'rgba(200, 155, 110, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.clientX, mouse.clientY, 170, 0, Math.PI * 2);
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

        const parallaxScale = s.layer === 0 ? 8 : s.layer === 1 ? 18 : 30;
        let px = s.x - mouse.x * parallaxScale;
        let py = s.y - mouse.y * parallaxScale;

        // Gentle cursor magnetic swirl/deflection
        if (mouse.active && !reduced) {
          const dx = px - mouse.clientX;
          const dy = py - mouse.clientY;
          const d = Math.hypot(dx, dy);
          if (d > 2 && d < 130) {
            const push = ((130 - d) / 130) * 12 * s.z;
            px += (dx / d) * push;
            py += (dy / d) * push;
          }
        }

        const twinkle = reduced ? 0.72 : 0.48 + 0.52 * Math.sin(s.phase + time * 0.0006 * s.z);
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
            ? `rgba(36, 122, 209, ${a * 0.8})`
            : `rgba(110, 133, 163, ${a})`;
        } else {
          ctx.fillStyle = light
            ? `rgba(21, 22, 26, ${a * 0.65})`
            : `rgba(244, 241, 234, ${a * 0.88})`;
        }
        ctx.fill();

        if (s.layer === 2) {
          luminousNodes.push({ x: px, y: py });
        }
      }

      // Constellation filaments among foreground stars
      ctx.lineWidth = 0.65;
      for (let i = 0; i < luminousNodes.length; i += 1) {
        for (let j = i + 1; j < luminousNodes.length; j += 1) {
          const dx = luminousNodes[i].x - luminousNodes[j].x;
          const dy = luminousNodes[i].y - luminousNodes[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 136) {
            const lineAlpha = (1 - dist / 136) * (light ? 0.045 : 0.095);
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

      // Shooting stars
      if (meteors.length > 0) {
        const nextMeteors: ShootingStar[] = [];
        for (const m of meteors) {
          m.x += m.vx;
          m.y += m.vy;
          m.life += 1;
          const progress = m.life / m.maxLife;
          if (progress < 1) {
            const alpha = Math.sin(progress * Math.PI) * (light ? 0.5 : 0.85);
            const tailX = m.x - m.vx * 4.5;
            const tailY = m.y - m.vy * 4.5;
            const grad = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
            const rgb = toneRgb(m.tone, light);
            grad.addColorStop(0, `rgba(${rgb}, 0)`);
            grad.addColorStop(1, `rgba(${rgb}, ${alpha})`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
            nextMeteors.push(m);
          }
        }
        meteors = nextMeteors;
      }

      // Expanding multi-ring shockwaves
      if (ripples.length > 0) {
        const nextRipples: RippleWave[] = [];
        for (const w of ripples) {
          w.r += 3.6;
          w.alpha *= 0.93;
          if (w.alpha > 0.025) {
            ctx.strokeStyle = `rgba(${toneRgb(w.tone, light)}, ${w.alpha})`;
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
            ctx.stroke();
            nextRipples.push(w);
          }
        }
        ripples = nextRipples;
      }

      // Supernova burst particles
      if (bursts.length > 0) {
        const nextBursts: BurstParticle[] = [];
        for (const p of bursts) {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.95;
          p.vy *= 0.95;
          p.alpha *= 0.93;
          if (p.alpha > 0.03) {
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

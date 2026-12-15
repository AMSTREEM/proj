'use client'

import { useEffect, useRef } from 'react'

interface Star {
  x: number
  y: number
  z: number
  r: number
  t: number
}

export function StarField({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let stars: Star[] = []
    let raf = 0
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio, 2)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.round((width * height) / 9000)
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        z: Math.random() * 0.9 + 0.1,
        r: Math.random() * 1.2 + 0.2,
        t: Math.random() * Math.PI * 2,
      }))
    }

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouse.tx = (e.clientX - rect.left) / rect.width - 0.5
      mouse.ty = (e.clientY - rect.top) / rect.height - 0.5
    }

    const draw = (time: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.05
      mouse.y += (mouse.ty - mouse.y) * 0.05
      ctx.clearRect(0, 0, width, height)
      const positions: { x: number; y: number; z: number }[] = []
      for (const s of stars) {
        const px = s.x - mouse.x * 40 * s.z
        const py = s.y - mouse.y * 40 * s.z
        const a = 0.35 + 0.65 * Math.abs(Math.sin(s.t + time * 0.0008 * s.z))
        ctx.beginPath();
        ctx.arc(px, py, s.r * s.z + 0.2, 0, Math.PI * 2);
        ctx.fillStyle =
          s.z > 0.84
            ? `rgba(76,141,255,${a})`
            : s.z > 0.55
              ? `rgba(147,197,253,${a * 0.78})`
              : `rgba(226,232,240,${a * 0.58})`;
        ctx.fill();
        if (s.z > 0.72) positions.push({ x: px, y: py, z: s.z });
      }
      ctx.lineWidth = 0.6;
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          const dx = positions[i].x - positions[j].x;
          const dy = positions[i].y - positions[j].y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 110) {
            ctx.strokeStyle = `rgba(147,197,253,${(1 - d / 110) * 0.16})`;
            ctx.beginPath();
            ctx.moveTo(positions[i].x, positions[i].y);
            ctx.lineTo(positions[j].x, positions[j].y);
            ctx.stroke();
          }
        }
      }
      if (!reduce) raf = requestAnimationFrame(draw)
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove)
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />
}

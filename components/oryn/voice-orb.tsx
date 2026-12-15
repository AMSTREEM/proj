'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

const noise = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uLevel;
uniform float uFreq;
varying vec3 vNormal;
varying vec3 vView;
varying float vDisp;
${noise}
void main(){
  float n = snoise(normal * uFreq + vec3(uTime * 0.35));
  float n2 = snoise(normal * (uFreq * 2.3) - vec3(uTime * 0.6));
  float disp = (n * 0.14 + n2 * 0.05) * (0.45 + uLevel * 1.6);
  vDisp = disp;
  vec3 pos = position + normal * disp;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`

const fragmentShader = /* glsl */ `
uniform vec3 uCobalt;
uniform vec3 uIce;
uniform vec3 uDeep;
uniform float uLevel;
varying vec3 vNormal;
varying vec3 vView;
varying float vDisp;
void main(){
  float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
  float band = smoothstep(-0.12, 0.2, vDisp);
  vec3 base = mix(uDeep, uIce, band * 0.68);
  vec3 col = mix(base, uCobalt, fres * (0.78 + uLevel * 0.48));
  col += uIce * pow(fres, 4.0) * 0.72;
  gl_FragColor = vec4(col, 1.0);
}
`

const STATE_TARGET: Record<OrbState, { level: number; freq: number; spin: number }> = {
  idle: { level: 0.08, freq: 1.4, spin: 0.12 },
  listening: { level: 0.35, freq: 1.8, spin: 0.25 },
  thinking: { level: 0.25, freq: 3.2, spin: 0.9 },
  speaking: { level: 0.55, freq: 2.2, spin: 0.35 },
}

function createInitialUniforms() {
  return {
    uTime: { value: 0 },
    uLevel: { value: 0.1 },
    uFreq: { value: 1.4 },
    uCobalt: { value: new THREE.Color('#4C8DFF') },
    uIce: { value: new THREE.Color('#93C5FD') },
    uDeep: { value: new THREE.Color('#08090B') },
  }
}

function Blob({ state, levelRef }: { state: OrbState; levelRef?: React.MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null)
  const uniformsRef = useRef(createInitialUniforms())
  const [initialUniforms] = useState(createInitialUniforms)

  useFrame((_, delta) => {
    const target = STATE_TARGET[state]
    const live = levelRef?.current ?? 0
    const level = Math.max(target.level, state === 'listening' || state === 'speaking' ? live : 0)
    const u = uniformsRef.current
    u.uTime.value += delta * (1 + target.spin)
    u.uLevel.value += (level - u.uLevel.value) * Math.min(1, delta * 6)
    u.uFreq.value += (target.freq - u.uFreq.value) * Math.min(1, delta * 2)

    if (mesh.current) {
      const mat = mesh.current.material as THREE.ShaderMaterial
      mat.uniforms.uTime.value = u.uTime.value
      mat.uniforms.uLevel.value = u.uLevel.value
      mat.uniforms.uFreq.value = u.uFreq.value
      mesh.current.rotation.y += delta * target.spin
      mesh.current.rotation.x += delta * target.spin * 0.3
      mesh.current.scale.setScalar(1 + u.uLevel.value * 0.12)
    }
  })

  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[1.25, 32]} />
      <shaderMaterial uniforms={initialUniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
    </mesh>
  )
}

function Ring({ state }: { state: OrbState }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (!ref.current) return
    ref.current.rotation.z += delta * (state === 'thinking' ? 1.4 : 0.2)
  })
  return (
    <mesh ref={ref} rotation={[Math.PI / 2.4, 0, 0]}>
      <torusGeometry args={[1.85, 0.006, 8, 128]} />
      <meshBasicMaterial color="#4C8DFF" transparent opacity={0.5} />
    </mesh>
  )
}

class OrbErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}

function FallbackOrb({ state }: { state: OrbState }) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div
        className={`size-48 rounded-full border border-primary/40 bg-[radial-gradient(circle_at_30%_30%,hsl(var(--primary)/0.75),hsl(var(--accent)/0.32)_55%,hsl(var(--background)))] shadow-[0_0_60px_-10px_hsl(var(--primary)/0.55)] transition-transform duration-500 ${
          state === 'listening' || state === 'speaking' ? 'scale-105' : ''
        }`}
      />
    </div>
  )
}

export function VoiceOrb({
  state = 'idle',
  levelRef,
  className,
}: {
  state?: OrbState
  levelRef?: React.MutableRefObject<number>
  className?: string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotion = () => setReducedMotion(mq.matches)
    syncMotion()
    mq.addEventListener('change', syncMotion)
    return () => mq.removeEventListener('change', syncMotion)
  }, [])

  useEffect(() => {
    const el = hostRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={hostRef} className={className} aria-hidden="true">
      <OrbErrorBoundary fallback={<FallbackOrb state={state} />}>
        <Canvas
          frameloop={inView && !reducedMotion ? 'always' : 'demand'}
          camera={{ position: [0, 0, 4.6], fov: 45 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
        >
          <Blob state={state} levelRef={levelRef} />
          <Ring state={state} />
        </Canvas>
      </OrbErrorBoundary>
    </div>
  )
}

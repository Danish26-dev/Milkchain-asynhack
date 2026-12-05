import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CanvasTexture, Group, MathUtils, Mesh, PMREMGenerator, SRGBColorSpace, type Texture } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createShadowTexture } from '../../../sections/hero/labelTexture'
import type { MooMood } from '../tour'

/**
 * MOO — procedural 3D dairy cow built from primitives (no external model).
 * Every mood is a set of pose targets that the frame loop eases towards, so
 * transitions blend instead of snapping.
 */

const C = {
  hide: '#F6F3EC',
  patch: '#1D2029',
  muzzle: '#E9A7A0',
  earInner: '#EDB7B0',
  horn: '#E8DAB9',
  hoof: '#3B3431',
  iris: '#2A1E1A',
  cobalt: '#1546D9',
  sun: '#F9B318',
}

type Pose = { hx: number; hy: number; hz: number; ear: number; look: [number, number]; tail: number; leg: number; bounce: number; nod: number }

const POSES: Record<MooMood, Pose> = {
  idle: { hx: 0.04, hy: 0, hz: 0, ear: 0, look: [0, 0], tail: 1, leg: 0, bounce: 0, nod: 0 },
  entering: { hx: 0, hy: 0.1, hz: 0, ear: -0.1, look: [0, 0], tail: 1.4, leg: 0, bounce: 0, nod: 0 },
  greeting: { hx: -0.05, hy: 0.05, hz: 0.04, ear: -0.15, look: [0, 0.01], tail: 1.6, leg: 1, bounce: 0, nod: 1 },
  listening: { hx: 0.02, hy: -0.16, hz: 0.22, ear: -0.2, look: [-0.012, 0.004], tail: 0.8, leg: 0, bounce: 0, nod: 0 },
  explaining: { hx: 0.03, hy: 0.06, hz: -0.04, ear: -0.05, look: [0.006, 0], tail: 1, leg: 0.45, bounce: 0, nod: 0.45 },
  thinking: { hx: -0.3, hy: 0.24, hz: 0.06, ear: 0.05, look: [0.01, 0.02], tail: 0.6, leg: 0, bounce: 0, nod: 0 },
  celebrating: { hx: -0.14, hy: 0, hz: 0, ear: -0.25, look: [0, 0.01], tail: 3, leg: 0.6, bounce: 1, nod: 0.3 },
  concerned: { hx: 0.2, hy: -0.08, hz: -0.1, ear: 0.6, look: [0, -0.012], tail: 0.35, leg: 0, bounce: 0, nod: 0 },
  leaving: { hx: 0.05, hy: -0.2, hz: 0, ear: 0, look: [0, 0], tail: 1.4, leg: 0, bounce: 0, nod: 0 },
}

function createBadgeTexture() {
  const s = 256
  const c = document.createElement('canvas')
  c.width = c.height = s
  const g = c.getContext('2d')!
  g.fillStyle = C.sun
  g.beginPath()
  g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = C.cobalt
  g.beginPath()
  g.arc(s / 2, s / 2, s / 2 - 22, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#FFFFFF'
  g.lineWidth = 26
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(78, 132)
  g.lineTo(112, 166)
  g.lineTo(180, 94)
  g.stroke()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function Environment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    return () => {
      scene.environment = null
      env.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

function Mat({ color, rough = 0.62 }: { color: string; rough?: number }) {
  return <meshStandardMaterial color={color} roughness={rough} metalness={0} envMapIntensity={0.35} />
}

function Ellipsoid({ r, color, rough, ...rest }: { r: [number, number, number]; color: string; rough?: number } & Omit<React.ComponentProps<'mesh'>, 'scale'>) {
  return (
    <mesh scale={r} {...rest}>
      <sphereGeometry args={[1, 32, 22]} />
      <Mat color={color} rough={rough} />
    </mesh>
  )
}

function Eye({ side, eyeRef }: { side: 1 | -1; eyeRef: React.RefObject<Group | null> }) {
  return (
    <group ref={eyeRef} position={[0.18 * side, 0.09, 0.34]}>
      <Ellipsoid r={[0.094, 0.098, 0.066]} color="#FFFFFF" rough={0.25} />
      <group name="iris">
        <Ellipsoid r={[0.06, 0.066, 0.034]} position={[0, -0.004, 0.046]} color={C.iris} rough={0.2} />
        <Ellipsoid r={[0.018, 0.018, 0.01]} position={[0.02, 0.024, 0.078]} color="#FFFFFF" rough={0.1} />
      </group>
    </group>
  )
}

function Cow({ mood, reduced, badge }: { mood: MooMood; reduced: boolean; badge: Texture }) {
  const root = useRef<Group>(null)
  const body = useRef<Mesh>(null)
  const head = useRef<Group>(null)
  const earL = useRef<Group>(null)
  const earR = useRef<Group>(null)
  const eyeL = useRef<Group>(null)
  const eyeR = useRef<Group>(null)
  const tail = useRef<Group>(null)
  const leg = useRef<Group>(null)
  const since = useRef(0)
  const nextBlink = useRef(1.8)
  const clockRef = useRef(0)

  useEffect(() => {
    since.current = clockRef.current
  }, [mood])

  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime()
    clockRef.current = t
    const p = POSES[mood]
    const age = t - since.current
    const k = 6
    const live = reduced ? 0 : 1

    // breathing and celebration bounce
    if (body.current) body.current.scale.set(0.62, 0.56 * (1 + live * 0.012 * Math.sin(t * 1.7)), 0.86)
    if (root.current) {
      const bounce = p.bounce * live * (age < 1.8 ? Math.abs(Math.sin(age * 7)) * 0.12 * (1 - age / 1.8) : 0)
      root.current.position.y = MathUtils.damp(root.current.position.y, bounce, 14, dt)
    }

    // head: pose + nod + a slow, slight idle look-around
    if (head.current) {
      const nod = p.nod * live * (mood === 'greeting' ? (age < 1.4 ? Math.sin(age * 7) * 0.12 : 0) : Math.sin(t * 2.2) * 0.05)
      head.current.rotation.x = MathUtils.damp(head.current.rotation.x, p.hx + nod, k, dt)
      // +0.42 turns the face back towards the viewer from the body's three-quarter angle
      head.current.rotation.y = MathUtils.damp(head.current.rotation.y, 0.42 + p.hy + Math.sin(t * 0.37) * 0.05 * live, k, dt)
      head.current.rotation.z = MathUtils.damp(head.current.rotation.z, p.hz, k, dt)
    }

    // ears: pose plus an occasional flick
    const flick = live * (Math.sin(t * 0.9) > 0.985 ? 0.35 : 0)
    if (earL.current) earL.current.rotation.z = MathUtils.damp(earL.current.rotation.z, 0.35 - p.ear - flick, 8, dt)
    if (earR.current) earR.current.rotation.z = MathUtils.damp(earR.current.rotation.z, -0.35 + p.ear, 8, dt)

    // blink every few seconds (deterministic rhythm)
    let lid = 1
    if (t > nextBlink.current) {
      const b = t - nextBlink.current
      lid = b < 0.07 ? 1 - b / 0.07 : b < 0.14 ? (b - 0.07) / 0.07 : 1
      if (b >= 0.14) nextBlink.current = t + 2.6 + ((Math.sin(t * 13.7) + 1) / 2) * 2.4
    }
    for (const eye of [eyeL.current, eyeR.current]) {
      if (!eye) continue
      eye.scale.y = Math.max(0.08, lid)
      const iris = eye.getObjectByName('iris')
      if (iris) {
        iris.position.x = MathUtils.damp(iris.position.x, p.look[0], 8, dt)
        iris.position.y = MathUtils.damp(iris.position.y, p.look[1], 8, dt)
      }
    }

    // tail sway
    if (tail.current) tail.current.rotation.z = live * Math.sin(t * 2.1 * p.tail) * 0.28 * Math.min(1.6, p.tail)

    // front-right leg gesture (a small hoof lift)
    if (leg.current) {
      const g = mood === 'greeting' ? (age < 1.8 ? Math.max(0, Math.sin(age * 3.5)) : 0) : mood === 'explaining' ? Math.max(0, Math.sin(t * 1.4)) ** 6 : mood === 'celebrating' && age < 1.6 ? 0.8 : 0
      leg.current.rotation.x = MathUtils.damp(leg.current.rotation.x, -0.9 * p.leg * g * (reduced ? 0.6 : 1), 8, dt)
    }
  })

  const legs: [number, number][] = [
    [0.3, 0.38],
    [-0.3, 0.38],
    [0.3, -0.55],
    [-0.3, -0.55],
  ]

  return (
    <group ref={root}>
      {/* body */}
      <mesh ref={body} position={[0, 0.98, -0.1]} scale={[0.62, 0.56, 0.86]}>
        <sphereGeometry args={[1, 48, 32]} />
        <Mat color={C.hide} />
      </mesh>
      {/* balanced patches: two on the flanks, one across the back */}
      <Ellipsoid r={[0.3, 0.26, 0.34]} position={[0.42, 1.08, -0.38]} rotation={[0, 0.3, 0.2]} color={C.patch} />
      <Ellipsoid r={[0.24, 0.27, 0.26]} position={[-0.43, 0.93, 0.12]} rotation={[0, -0.2, -0.15]} color={C.patch} />
      <Ellipsoid r={[0.26, 0.12, 0.24]} position={[0.02, 1.48, -0.6]} color={C.patch} />

      {/* legs */}
      {legs.map(([x, z], i) =>
        i === 0 ? (
          <group key={i} ref={leg} position={[x, 0.72, z]}>
            <Leg />
          </group>
        ) : (
          <group key={i} position={[x, 0.72, z]}>
            <Leg />
          </group>
        ),
      )}

      {/* tail */}
      <group ref={tail} position={[0.2, 1.2, -0.88]} rotation={[0, 0.6, 0]}>
        <mesh position={[0, -0.27, -0.09]} rotation={[0.3, 0, 0]}>
          <cylinderGeometry args={[0.027, 0.032, 0.56, 12]} />
          <Mat color={C.hide} />
        </mesh>
        <Ellipsoid r={[0.065, 0.11, 0.065]} position={[0, -0.58, -0.18]} color={C.patch} />
      </group>

      {/* collar with Milk Chain verification badge */}
      {/* front half-ring only: the back half would sit inside the neck */}
      <mesh position={[0, 1.2, 0.5]} rotation={[Math.PI / 2 + 0.55, 0, 0]}>
        <torusGeometry args={[0.36, 0.055, 20, 64, Math.PI]} />
        <meshStandardMaterial color={C.cobalt} roughness={0.35} metalness={0.15} envMapIntensity={0.6} />
      </mesh>
      <group position={[0, 1.02, 0.86]} rotation={[0.3, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.03, 40]} />
          <meshStandardMaterial color={C.sun} roughness={0.3} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.017]}>
          <circleGeometry args={[0.096, 40]} />
          <meshStandardMaterial map={badge} roughness={0.35} />
        </mesh>
      </group>

      {/* head */}
      <group ref={head} position={[0, 1.55, 0.72]}>
        <Ellipsoid r={[0.42, 0.4, 0.44]} color={C.hide} />
        <Ellipsoid r={[0.2, 0.16, 0.16]} position={[0.2, 0.26, 0.06]} rotation={[0, 0, 0.4]} color={C.patch} />
        {/* muzzle */}
        <Ellipsoid r={[0.28, 0.2, 0.22]} position={[0, -0.18, 0.32]} color={C.muzzle} rough={0.5} />
        <Ellipsoid r={[0.04, 0.028, 0.02]} position={[0.095, -0.15, 0.53]} color="#8B4F4A" />
        <Ellipsoid r={[0.04, 0.028, 0.02]} position={[-0.095, -0.15, 0.53]} color="#8B4F4A" />
        <Eye side={1} eyeRef={eyeR} />
        <Eye side={-1} eyeRef={eyeL} />
        {/* horns */}
        {[1, -1].map((s) => (
          <mesh key={s} position={[0.2 * s, 0.4, -0.02]} rotation={[-0.15, 0, -0.6 * s]}>
            <coneGeometry args={[0.06, 0.24, 24]} />
            <Mat color={C.horn} rough={0.4} />
          </mesh>
        ))}
        {/* ears, pivoting at the skull */}
        {[1, -1].map((s) => (
          <group key={s} ref={s === 1 ? earR : earL} position={[0.36 * s, 0.14, -0.02]}>
            <Ellipsoid r={[0.21, 0.085, 0.12]} position={[0.16 * s, 0, 0]} color={C.hide} />
            <Ellipsoid r={[0.15, 0.05, 0.07]} position={[0.17 * s, 0, 0.055]} color={C.earInner} />
          </group>
        ))}
      </group>
    </group>
  )
}

function Leg() {
  return (
    <>
      <mesh position={[0, -0.32, 0]}>
        <capsuleGeometry args={[0.105, 0.46, 8, 20]} />
        <Mat color={C.hide} />
      </mesh>
      <mesh position={[0, -0.66, 0.01]}>
        <cylinderGeometry args={[0.115, 0.125, 0.11, 24]} />
        <Mat color={C.hoof} rough={0.45} />
      </mesh>
    </>
  )
}

function Scene({ mood, reduced }: { mood: MooMood; reduced: boolean }) {
  const badge = useMemo(createBadgeTexture, [])
  const shadow = useMemo(createShadowTexture, [])
  useEffect(
    () => () => {
      badge.dispose()
      shadow.dispose()
    },
    [badge, shadow],
  )
  return (
    <>
      <Environment />
      <hemisphereLight args={['#ffffff', '#d8d4c8', 0.75]} />
      <directionalLight position={[2.5, 4, 3.5]} intensity={1.15} />
      <directionalLight position={[-3, 2, -2]} intensity={0.45} color="#bcd0ff" />
      <group rotation={[0, -0.85, 0]} position={[0.08, -0.05, 0]}>
        <Cow mood={mood} reduced={reduced} badge={badge} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
    </>
  )
}

/** Renders at ~30 fps and stops while the tab is hidden: a character this size needs no more. */
function Ticker() {
  const { invalidate } = useThree()
  useEffect(() => {
    let id = 0
    const start = () => {
      clearInterval(id)
      if (!document.hidden) id = window.setInterval(() => invalidate(), 33)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', start)
    }
  }, [invalidate])
  return null
}

export default function MooScene({ mood, label }: { mood: MooMood; label: string }) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  return (
    <div className="moo-canvas" role="img" aria-label={label}>
      <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [0, 1.2, 4.6], fov: 30 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)}>
        <Ticker />
        <Scene mood={mood} reduced={reduced} />
      </Canvas>
    </div>
  )
}

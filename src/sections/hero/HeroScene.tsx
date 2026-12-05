import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  PMREMGenerator,
  PlaneGeometry,
  Points,
  QuadraticBezierCurve3,
  Vector3,
  type MeshBasicMaterial,
  type Texture,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createLabelTexture, createShadowTexture } from './labelTexture'
import './HeroScene.css'

const COBALT = new Color('#1546D9')
const SUN = new Color('#F9B318')

const POUCH_W = 1.5
const POUCH_H = 2.25
const POUCH_D = 0.3

function usePrefersReducedMotion() {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  return reduced
}

/** Pillow-shaped pouch face: a subdivided plane inflated toward the centre, flat at the seams. */
function createPouchFace() {
  const g = new PlaneGeometry(POUCH_W, POUCH_H, 48, 72)
  const pos = g.attributes.position as BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const u = x / (POUCH_W / 2)
    const v = y / (POUCH_H / 2)
    const fx = Math.pow(Math.max(0, 1 - u * u), 0.55)
    const fy = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 3.2)), 0.6)
    // slightly fuller at the bottom, as liquid settles
    const settle = 1 + 0.12 * (1 - (v + 1) / 2)
    pos.setZ(i, POUCH_D * fx * fy * settle)
    // pinch the width a touch near the crimped seals
    pos.setX(i, x * (1 - 0.05 * Math.pow(Math.abs(v), 6)))
  }
  g.computeVertexNormals()
  return g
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

function Pouch({ label, reduced }: { label: Texture; reduced: boolean }) {
  const face = useMemo(createPouchFace, [])
  const scan = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    if (!scan.current) return
    const t = clock.getElapsedTime()
    // the scan beam sweeps the identity panel, then rests briefly
    const cycle = (t % 4.2) / 4.2
    const p = reduced ? 0.5 : MathUtils.smoothstep(cycle, 0.08, 0.72)
    scan.current.position.y = MathUtils.lerp(0.2, -0.75, p)
    const mat = scan.current.material as MeshBasicMaterial
    mat.opacity = reduced ? 0 : Math.sin(p * Math.PI) * 0.85
  })

  return (
    <group>
      <mesh geometry={face} castShadow>
        <meshPhysicalMaterial map={label} roughness={0.62} clearcoat={0.22} clearcoatRoughness={0.45} envMapIntensity={0.25} />
      </mesh>
      <mesh geometry={face} rotation={[0, Math.PI, 0]}>
        <meshPhysicalMaterial color="#f1f0eb" roughness={0.6} clearcoat={0.25} clearcoatRoughness={0.45} envMapIntensity={0.25} />
      </mesh>
      {/* crimped heat seals */}
      {[POUCH_H / 2 + 0.03, -POUCH_H / 2 - 0.03].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[POUCH_W * 0.97, 0.11, 0.025]} />
          <meshPhysicalMaterial color="#e4e2da" roughness={0.5} clearcoat={0.4} />
        </mesh>
      ))}
      {/* scan beam */}
      <mesh ref={scan} position={[0, 0, POUCH_D + 0.03]}>
        <planeGeometry args={[POUCH_W * 0.78, 0.022]} />
        <meshBasicMaterial color={SUN} transparent opacity={0} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

function VerificationRing({ reduced }: { reduced: boolean }) {
  const ring = useRef<Group>(null)
  useFrame((_, dt) => {
    if (ring.current && !reduced) ring.current.rotation.z += dt * 0.18
  })
  return (
    <group rotation={[Math.PI / 2.25, 0, 0]}>
      <group ref={ring}>
        <mesh>
          <torusGeometry args={[1.42, 0.016, 16, 160]} />
          <meshStandardMaterial color={COBALT} emissive={COBALT} emissiveIntensity={0.55} metalness={0.4} roughness={0.25} />
        </mesh>
        {/* ticks around the ring read as a precision instrument */}
        {Array.from({ length: 48 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 1.52, Math.sin(a) * 1.52, 0]} rotation={[0, 0, a]}>
              <boxGeometry args={[i % 6 === 0 ? 0.09 : 0.04, 0.008, 0.008]} />
              <meshBasicMaterial color={COBALT} transparent opacity={i % 6 === 0 ? 0.9 : 0.4} />
            </mesh>
          )
        })}
      </group>
      <mesh>
        <torusGeometry args={[1.64, 0.004, 8, 160]} />
        <meshBasicMaterial color={COBALT} transparent opacity={0.25} />
      </mesh>
    </group>
  )
}

const NODES: [number, number, number][] = [
  [-1.75, 1.2, -0.4],
  [1.75, 0.9, -0.7],
  [-1.7, -1.05, 0.35],
  [1.72, -1.2, 0.2],
]

function SupplyNodes({ reduced }: { reduced: boolean }) {
  const curves = useMemo(
    () =>
      NODES.map(([x, y, z]) => {
        const start = new Vector3(x, y, z)
        const dir = new Vector3(x, 0, z).normalize()
        const end = dir.multiplyScalar(1.42).setY(y * 0.12)
        const mid = start.clone().lerp(end, 0.5).add(new Vector3(0, 0.25, 0))
        return new QuadraticBezierCurve3(start, mid, end)
      }),
    [],
  )
  const lines = useMemo(() => {
    const mat = new LineBasicMaterial({ color: COBALT, transparent: true, opacity: 0.35 })
    return curves.map((c) => new Line(new BufferGeometry().setFromPoints(c.getPoints(40)), mat))
  }, [curves])
  const pulses = useRef<(Mesh | null)[]>([])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    pulses.current.forEach((m, i) => {
      if (!m) return
      const p = reduced ? 1 : ((t * 0.35 + i * 0.27) % 1)
      m.position.copy(curves[i].getPoint(p))
      ;(m.material as MeshBasicMaterial).opacity = reduced ? 0 : Math.sin(p * Math.PI)
    })
  })

  return (
    <group>
      {NODES.map((p, i) => (
        <group key={i} position={p}>
          <mesh>
            <sphereGeometry args={[0.075, 24, 24]} />
            <meshStandardMaterial color={COBALT} emissive={COBALT} emissiveIntensity={0.4} metalness={0.3} roughness={0.3} />
          </mesh>
          <mesh>
            <torusGeometry args={[0.15, 0.006, 8, 48]} />
            <meshBasicMaterial color={COBALT} transparent opacity={0.45} />
          </mesh>
        </group>
      ))}
      {lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      {curves.map((_, i) => (
        <mesh key={i} ref={(m) => void (pulses.current[i] = m)}>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshBasicMaterial color={SUN} transparent opacity={0} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/** A slow, swirling pool of milk-white particles beneath the pouch. */
function MilkParticles({ reduced }: { reduced: boolean }) {
  const ref = useRef<Points>(null)
  const geo = useMemo(() => {
    const n = 320
    const arr = new Float32Array(n * 3)
    let s = 7
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2
      const r = 0.6 + Math.pow(rand(), 0.7) * 1.7
      arr[i * 3] = Math.cos(a) * r
      arr[i * 3 + 1] = (rand() - 0.5) * 0.06
      arr[i * 3 + 2] = Math.sin(a) * r
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(arr, 3))
    return g
  }, [])
  useFrame((_, dt) => {
    if (ref.current && !reduced) ref.current.rotation.y += dt * 0.06
  })
  return (
    <points ref={ref} geometry={geo} position={[0, -1.5, 0]}>
      <pointsMaterial color="#8fa6ea" size={0.022} sizeAttenuation transparent opacity={0.9} depthWrite={false} />
    </points>
  )
}

/** A glossy milk surface under the pouch with slow, expanding ripples. */
function MilkPool({ shadow, reduced }: { shadow: Texture; reduced: boolean }) {
  const ripples = useRef<(Mesh | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    ripples.current.forEach((m, i) => {
      if (!m) return
      const p = reduced ? 0.5 : ((t * 0.16 + i / 3) % 1)
      m.scale.setScalar(0.35 + p * 0.75)
      ;(m.material as MeshBasicMaterial).opacity = (1 - p) * 0.55
    })
  })
  return (
    <group position={[0, -1.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[3.4, 3.4]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
      <mesh>
        <circleGeometry args={[1.1, 96]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.2} clearcoat={0.8} clearcoatRoughness={0.1} envMapIntensity={0.4} transparent opacity={0.8} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => void (ripples.current[i] = m)} position={[0, 0, 0.004]}>
          <ringGeometry args={[1.0, 1.025, 96]} />
          <meshBasicMaterial color="#c8d3f3" transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

function Rig({ children, reduced }: { children: ReactNode; reduced: boolean }) {
  const group = useRef<Group>(null)
  const { size, camera } = useThree()

  // keep the composition fitted to the container
  const scale = size.width < 420 ? 0.88 : size.width < 640 ? 0.95 : 1.04
  const entrance = useRef(0)

  useFrame(({ pointer, clock }, dt) => {
    const g = group.current
    if (!g) return
    const t = clock.getElapsedTime()
    entrance.current = Math.min(1, entrance.current + dt / 1.4)
    const e = 1 - Math.pow(1 - entrance.current, 3)

    const targetY = (reduced ? 0 : pointer.x * 0.45) + (1 - e) * -0.9 + (reduced ? 0 : Math.sin(t * 0.35) * 0.12)
    const targetX = reduced ? 0 : -pointer.y * 0.18
    g.rotation.y = MathUtils.damp(g.rotation.y, targetY - 0.32, 3.5, dt)
    g.rotation.x = MathUtils.damp(g.rotation.x, targetX + 0.04, 3.5, dt)
    g.position.y = (reduced ? 0 : Math.sin(t * 0.9) * 0.06) + (1 - e) * -0.4
    g.scale.setScalar(scale * (0.92 + 0.08 * e))

    camera.position.x = MathUtils.damp(camera.position.x, reduced ? 0 : pointer.x * 0.25, 2, dt)
    camera.position.y = MathUtils.damp(camera.position.y, 0.25 + (reduced ? 0 : pointer.y * 0.15), 2, dt)
    camera.lookAt(0, -0.05, 0)
  })

  return <group ref={group}>{children}</group>
}

function Scene({ reduced }: { reduced: boolean }) {
  const label = useMemo(createLabelTexture, [])
  const shadow = useMemo(createShadowTexture, [])
  useEffect(
    () => () => {
      label.dispose()
      shadow.dispose()
    },
    [label, shadow],
  )

  return (
    <>
      <Environment />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={['#ffffff', '#c9c5b6', 0.6]} />
      <directionalLight position={[4, 3.5, 3]} intensity={0.85} />
      <directionalLight position={[-4, 2, -3]} intensity={0.6} color="#bcd0ff" />

      <Rig reduced={reduced}>
        <Pouch label={label} reduced={reduced} />
        <VerificationRing reduced={reduced} />
        <SupplyNodes reduced={reduced} />
        <MilkParticles reduced={reduced} />
      </Rig>

      <MilkPool shadow={shadow} reduced={reduced} />
    </>
  )
}

export default function HeroScene() {
  const reduced = usePrefersReducedMotion()
  const wrap = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)

  // stop rendering when the hero is scrolled out of view
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={wrap} className="hero-scene" role="img" aria-label="Interactive 3D milk pouch with a decorative serialized identity panel, a blue verification ring and connected supply-chain checkpoints">
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 1.75]}
        flat
        camera={{ position: [0, 0.25, 6.2], fov: 38 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <Scene reduced={reduced} />
      </Canvas>
    </div>
  )
}

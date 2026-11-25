import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ChevronLeft, ChevronRight, Flag, LocateFixed, Map, Play } from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { RoadmapStop } from './learning-roadmap';

const routePoints = [
  new THREE.Vector3(-6, 0.18, 2.6),
  new THREE.Vector3(0, 0.18, -1.4),
  new THREE.Vector3(6.1, 0.18, 2.1),
];

function Controls({
  focus,
  focusToken,
  reducedMotion,
}: {
  focus: THREE.Vector3;
  focusToken: number;
  reducedMotion: boolean;
}) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  useFrame(() => controlsRef.current?.update());
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controlsRef.current = controls;
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.minDistance = 7;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = 1.25;
    controls.target.copy(focus);
    controls.update();
    return () => {
      controlsRef.current = null;
      controls.dispose();
    };
  }, [camera, focus, gl, reducedMotion]);
  useEffect(() => {
    const destination = new THREE.Vector3(focus.x + 8, 9.5, focus.z + 10);
    if (reducedMotion) {
      camera.position.copy(destination);
      camera.lookAt(focus);
      return;
    }
    const start = camera.position.clone();
    const started = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const t = Math.min(1, (now - started) / 650);
      const eased = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(start, destination, eased);
      camera.lookAt(focus);
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [camera, focus, focusToken, reducedMotion]);
  return null;
}

function Road() {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(routePoints), []);
  const samples = useMemo(() => curve.getPoints(34), [curve]);
  return (
    <group>
      {samples.slice(0, -1).map((point, index) => {
        const next = samples[index + 1];
        const midpoint = point.clone().add(next).multiplyScalar(0.5);
        const length = point.distanceTo(next) + 0.12;
        const angle = Math.atan2(next.x - point.x, next.z - point.z);
        return (
          <group key={index} position={midpoint} rotation={[0, angle, 0]}>
            <mesh receiveShadow>
              <boxGeometry args={[2.55, 0.16, length]} />
              <meshStandardMaterial color="#52636d" roughness={0.92} />
            </mesh>
            {index % 3 === 0 && (
              <mesh position={[0, 0.1, 0]}>
                <boxGeometry args={[0.08, 0.025, length * 0.55]} />
                <meshStandardMaterial color="#fff8dc" />
              </mesh>
            )}
            <mesh position={[-1.63, 0.08, 0]}>
              <boxGeometry args={[0.72, 0.05, length + 0.06]} />
              <meshStandardMaterial color="#d88987" />
            </mesh>
            <mesh position={[-1.22, 0.12, 0]}>
              <boxGeometry args={[0.07, 0.03, length + 0.06]} />
              <meshStandardMaterial color="#fff" />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function House({
  position,
  color,
  tall = false,
}: {
  position: [number, number, number];
  color: string;
  tall?: boolean;
}) {
  return (
    <group position={position}>
      <mesh position={[0, tall ? 0.9 : 0.65, 0]} castShadow>
        <boxGeometry args={[1.35, tall ? 1.8 : 1.3, 1.15]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh
        position={[0, tall ? 1.95 : 1.45, 0]}
        rotation={[0, Math.PI / 4, 0]}
        castShadow
      >
        <coneGeometry args={[1.05, 0.72, 4]} />
        <meshStandardMaterial color="#9b4f43" />
      </mesh>
      <mesh position={[-0.32, 0.72, 0.581]}>
        <boxGeometry args={[0.24, 0.35, 0.025]} />
        <meshStandardMaterial color="#a9dded" />
      </mesh>
      <mesh position={[0.32, 0.72, 0.581]}>
        <boxGeometry args={[0.24, 0.35, 0.025]} />
        <meshStandardMaterial color="#a9dded" />
      </mesh>
    </group>
  );
}

function Tree({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 0.9, 8]} />
        <meshStandardMaterial color="#7a583c" />
      </mesh>
      <mesh position={[0, 1.2, 0]} castShadow>
        <coneGeometry args={[0.62, 1.35, 9]} />
        <meshStandardMaterial color="#3e9b62" />
      </mesh>
    </group>
  );
}

function CanalAndBridge() {
  return (
    <group>
      <mesh position={[0, -0.02, 3.8]}>
        <boxGeometry args={[18, 0.08, 1.55]} />
        <meshStandardMaterial
          color="#55bad1"
          metalness={0.08}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[0, 0.15, 3.8]}>
        <boxGeometry args={[3.6, 0.22, 1.8]} />
        <meshStandardMaterial color="#b69b73" />
      </mesh>
      {[-1.65, 1.65].map((x) => (
        <mesh key={x} position={[x, 0.46, 3.8]}>
          <boxGeometry args={[0.09, 0.55, 1.75]} />
          <meshStandardMaterial color="#f2e4c8" />
        </mesh>
      ))}
    </group>
  );
}

function ZebraCrossing() {
  return (
    <group position={[0.1, 0.34, -1.3]} rotation={[0, -0.63, 0]}>
      {[-0.75, -0.45, -0.15, 0.15, 0.45, 0.75].map((x) => (
        <mesh key={x} position={[x, 0, 0]}>
          <boxGeometry args={[0.16, 0.025, 1.65]} />
          <meshStandardMaterial color="#f7f7ed" />
        </mesh>
      ))}
    </group>
  );
}

function TrafficLight({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.045, 0.06, 1.6, 8]} />
        <meshStandardMaterial color="#283941" />
      </mesh>
      <mesh position={[0, 1.72, 0]}>
        <boxGeometry args={[0.32, 0.75, 0.3]} />
        <meshStandardMaterial color="#20313a" />
      </mesh>
      <mesh position={[0, 1.92, 0.16]}>
        <circleGeometry args={[0.09, 16]} />
        <meshStandardMaterial color="#e64d45" emissive="#7a110d" />
      </mesh>
      <mesh position={[0, 1.51, 0.16]}>
        <circleGeometry args={[0.09, 16]} />
        <meshStandardMaterial color="#4bd279" emissive="#184f2a" />
      </mesh>
    </group>
  );
}

function Windmill({ reducedMotion }: { reducedMotion: boolean }) {
  const blades = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!reducedMotion && blades.current)
      blades.current.rotation.z += delta * 0.28;
  });
  return (
    <group position={[6.9, 0, -3.3]}>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.42, 0.7, 1.8, 8]} />
        <meshStandardMaterial color="#f1e2ba" />
      </mesh>
      <mesh position={[0, 1.92, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.72, 0.7, 4]} />
        <meshStandardMaterial color="#a95745" />
      </mesh>
      <group ref={blades} position={[0, 1.72, 0.48]}>
        {[0, Math.PI / 2].map((rotation) => (
          <mesh key={rotation} rotation={[0, 0, rotation]}>
            <boxGeometry args={[0.12, 3.15, 0.06]} />
            <meshStandardMaterial color="#faf5dc" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Marker({
  stop,
  position,
  selected,
  onSelect,
}: {
  stop: RoadmapStop;
  position: THREE.Vector3;
  selected: boolean;
  onSelect: () => void;
}) {
  const color =
    stop.status === 'complete'
      ? '#16a784'
      : stop.status === 'current'
        ? '#ffd229'
        : stop.status === 'locked'
          ? '#94a3ad'
          : '#f4faf7';
  return (
    <group
      position={[position.x, 0.25, position.z]}
      onClick={(event) => {
        event.stopPropagation();
        if (stop.status !== 'locked') onSelect();
      }}
      onPointerOver={(event) => {
        if (stop.status !== 'locked')
          event.object.parent && (document.body.style.cursor = 'pointer');
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh position={[0, 0.75, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.52, 1.5, 18]} />
        <meshStandardMaterial color="#173a52" />
      </mesh>
      <mesh position={[0, 1.72, 0]} castShadow>
        <sphereGeometry args={[0.72, 24, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={selected ? '#735d00' : '#000'}
          emissiveIntensity={selected ? 0.24 : 0}
        />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.9, 1.15, 28]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={selected ? 0.9 : 0.42}
        />
      </mesh>
    </group>
  );
}

function Car({
  target,
  reducedMotion,
}: {
  target: THREE.Vector3;
  reducedMotion: boolean;
}) {
  const car = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    if (!car.current) return;
    const speed = reducedMotion ? 1 : Math.min(1, delta * 2.6);
    car.current.position.lerp(target, speed);
    if (!reducedMotion)
      car.current.position.y =
        0.47 + Math.sin(state.clock.elapsedTime * 2) * 0.015;
  });
  return (
    <group ref={car} position={target.clone().setY(0.47)}>
      <mesh castShadow>
        <boxGeometry args={[1.05, 0.38, 1.65]} />
        <meshStandardMaterial color="#ffd126" />
      </mesh>
      <mesh position={[0, 0.37, -0.08]} castShadow>
        <boxGeometry args={[0.82, 0.4, 0.86]} />
        <meshStandardMaterial color="#f5c51d" />
      </mesh>
      <mesh position={[0, 0.4, 0.37]}>
        <boxGeometry args={[0.7, 0.25, 0.03]} />
        <meshStandardMaterial color="#86cfe0" />
      </mesh>
      {[-0.53, 0.53].flatMap((x) =>
        [-0.48, 0.48].map((z) => (
          <mesh
            key={`${x}-${z}`}
            position={[x, -0.16, z]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.19, 0.19, 0.14, 12]} />
            <meshStandardMaterial color="#26333a" />
          </mesh>
        )),
      )}
    </group>
  );
}

function Scene({
  stops,
  selectedIndex,
  currentIndex,
  focusToken,
  reducedMotion,
  onSelect,
}: {
  stops: RoadmapStop[];
  selectedIndex: number;
  currentIndex: number;
  focusToken: number;
  reducedMotion: boolean;
  onSelect: (index: number) => void;
}) {
  const focus =
    routePoints[selectedIndex] ?? routePoints[currentIndex] ?? routePoints[0];
  const carTarget = routePoints[Math.max(0, currentIndex)] ?? routePoints[0];
  return (
    <>
      <color attach="background" args={['#dff3f5']} />
      <fog attach="fog" args={['#dff3f5', 18, 34]} />
      <ambientLight intensity={1.35} />
      <directionalLight position={[5, 12, 8]} intensity={1.65} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 22]} />
        <meshStandardMaterial color="#9fd486" />
      </mesh>
      <Road />
      <CanalAndBridge />
      <ZebraCrossing />
      <TrafficLight position={[-1.15, 0, -2.05]} />
      <TrafficLight position={[1.25, 0, -0.62]} />
      <House position={[-7, 0, -1.7]} color="#e8aa91" />
      <House position={[-5.2, 0, -2.5]} color="#efc77f" tall />
      <House position={[-3.5, 0, -3]} color="#df8f83" />
      <House position={[2.5, 0, -3.5]} color="#e6b689" tall />
      <Tree position={[-8, 0, 4.7]} />
      <Tree position={[-4.6, 0, 5.4]} scale={0.8} />
      <Tree position={[3.8, 0, 4.8]} />
      <Tree position={[7.8, 0, 4.4]} scale={0.85} />
      <Tree position={[5.1, 0, -4.1]} scale={0.7} />
      <Windmill reducedMotion={reducedMotion} />
      {stops.map((stop, index) => (
        <Marker
          key={stop.topic.id}
          stop={stop}
          position={routePoints[index]}
          selected={index === selectedIndex}
          onSelect={() => onSelect(index)}
        />
      ))}
      {currentIndex >= 0 && <Car target={carTarget} reducedMotion={reducedMotion} />}
      <Controls
        focus={focus}
        focusToken={focusToken}
        reducedMotion={reducedMotion}
      />
    </>
  );
}

export function AdventureRoadmap({
  stops,
  selectedTopicID,
  currentTopicID,
  onSelect,
}: {
  stops: RoadmapStop[];
  selectedTopicID: string;
  currentTopicID?: string;
  onSelect: (id: string) => void;
}) {
  const globalCurrentIndex = Math.max(
    0,
    stops.findIndex((stop) => stop.topic.id === currentTopicID),
  );
  const currentArea = Math.floor(globalCurrentIndex / 3);
  const areaCount = Math.max(1, Math.ceil(stops.length / 3));
  const [view, setView] = useState<'journey' | 'explore'>('journey');
  const [area, setArea] = useState(currentArea);
  const selectedGlobalIndex = Math.max(
    0,
    stops.findIndex((stop) => stop.topic.id === selectedTopicID),
  );
  useEffect(() => {
    if (view === 'journey') setArea(Math.floor(selectedGlobalIndex / 3));
  }, [selectedGlobalIndex, view]);
  const start = area * 3;
  const visibleStops = stops.slice(start, start + 3);
  const selectedIndex = Math.max(
    0,
    visibleStops.findIndex((stop) => stop.topic.id === selectedTopicID),
  );
  const currentIndex = visibleStops.findIndex((stop) => stop.topic.id === currentTopicID);
  const [focusToken, setFocusToken] = useState(0);
  const previousCurrentTopic = useRef(currentTopicID);
  useEffect(() => {
    if (
      currentTopicID &&
      previousCurrentTopic.current &&
      previousCurrentTopic.current !== currentTopicID
    ) {
      onSelect(currentTopicID);
      setFocusToken((value) => value + 1);
    }
    previousCurrentTopic.current = currentTopicID;
  }, [currentTopicID, onSelect]);
  const reducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const selected = visibleStops[selectedIndex];
  const completedTopics = stops.filter((stop) => stop.status === 'complete').length;
  const selectJourneyStop = (stop: RoadmapStop, index: number) => {
    if (stop.status === 'locked') return;
    setArea(Math.floor(index / 3));
    onSelect(stop.topic.id);
    setFocusToken((value) => value + 1);
  };
  return (
    <section className="adventure-shell">
      <div className="adventure-navigation-header">
        <div className="adventure-view-toggle" role="group" aria-label="3D roadmap view">
          <button type="button" aria-pressed={view === 'journey'} onClick={() => setView('journey')}><Map size={16} /> Full Journey</button>
          <button type="button" aria-pressed={view === 'explore'} onClick={() => setView('explore')}>Explore 3D</button>
        </div>
        <p><strong>{completedTopics}/{stops.length}</strong> topics complete · Area {area + 1} of {areaCount}</p>
      </div>
      {view === 'journey' && (
        <nav className="adventure-full-journey" aria-label="Full learning journey">
          <span className="journey-start">Start</span>
          {stops.map((stop, index) => (
            <button
              key={stop.topic.id}
              type="button"
              disabled={stop.status === 'locked'}
              aria-current={stop.topic.id === currentTopicID ? 'step' : undefined}
              aria-pressed={stop.topic.id === selectedTopicID}
              className={`journey-${stop.status}`}
              onClick={() => selectJourneyStop(stop, index)}
            >
              <span>{stop.status === 'complete' ? '✓' : index + 1}</span>
              <small>{stop.topic.title}</small>
            </button>
          ))}
          <Link to="/exams" className="journey-exam"><Flag size={15} /> Final exam</Link>
        </nav>
      )}
      {view === 'explore' && (
        <div className="adventure-area-navigation">
          <button type="button" disabled={area === 0} onClick={() => { setArea((value) => value - 1); setFocusToken((value) => value + 1); }}><ChevronLeft size={17} /> Previous area</button>
          <span>Topics {start + 1}–{Math.min(start + 3, stops.length)} of {stops.length}</span>
          <button type="button" disabled={area >= areaCount - 1} onClick={() => { setArea((value) => value + 1); setFocusToken((value) => value + 1); }}>Next area <ChevronRight size={17} /></button>
        </div>
      )}
      <div
        className="adventure-map"
        aria-label="Interactive three-topic driving adventure"
      >
        <Suspense fallback={null}>
          <Canvas
            camera={{ position: [10, 10, 13], fov: 42 }}
            dpr={[1, 1.5]}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <Scene
              stops={visibleStops}
              selectedIndex={selectedIndex}
              currentIndex={currentIndex}
              focusToken={focusToken}
              reducedMotion={reducedMotion}
              onSelect={(index) => onSelect(visibleStops[index].topic.id)}
            />
          </Canvas>
        </Suspense>
        <div className="adventure-map-tools">
          <button
            type="button"
            onClick={() => {
              setArea(currentArea);
              onSelect(currentTopicID ?? stops[0]?.topic.id);
              setFocusToken((value) => value + 1);
            }}
          >
            <LocateFixed size={17} />
            Return to my car
          </button>
        </div>
        <p className="adventure-help">
          Drag to explore · Scroll or pinch to zoom
        </p>
      </div>
      <div
        className="adventure-destinations"
        role="list"
        aria-label="Adventure destinations"
      >
        {visibleStops.map((stop, index) => (
          <button
            role="listitem"
            type="button"
            key={stop.topic.id}
            disabled={stop.status === 'locked'}
            aria-pressed={stop.topic.id === selected?.topic.id}
            onClick={() => onSelect(stop.topic.id)}
          >
            <span>{start + index + 1}</span>
            <strong>{stop.topic.title}</strong>
            <small>
              {stop.done}/{stop.lessons.length} lessons
            </small>
          </button>
        ))}
      </div>
      {selected && (
        <aside className="adventure-selection">
          <div>
            <p>
              {selected.status === 'complete'
                ? 'DESTINATION COMPLETE'
                : selected.status === 'current'
                  ? 'CURRENT DESTINATION'
                  : 'NEXT DESTINATION'}
            </p>
            <h2>{selected.topic.title}</h2>
            <span>
              {selected.done} of {selected.lessons.length} lessons completed
            </span>
          </div>
          <div className="adventure-actions">
            <Link to={`/topics/${selected.topic.id}`}>
              Open topic <ChevronRight size={17} />
            </Link>
            {selected.nextLesson && (
              <Link
                className="primary"
                to={`/lessons/${selected.nextLesson.id}`}
              >
                <Play size={16} />
                Continue learning
              </Link>
            )}
          </div>
        </aside>
      )}
      <Link to="/exams" className="adventure-final-destination">
        <Flag size={17} />
        <span>
          <strong>Mock exam destination</strong>
          <small>Your final practice stop</small>
        </span>
        <ChevronRight size={17} />
      </Link>
    </section>
  );
}

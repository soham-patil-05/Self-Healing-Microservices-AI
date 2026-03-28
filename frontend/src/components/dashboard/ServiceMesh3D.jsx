/**
 * 3D Live Infrastructure Topology — White Theme Edition
 * Grey-white icosahedron fill with black edges, click-to-zoom, glassmorphic panels
 * Cross-references incidents to show AI blue during analysis/recovery
 */
import { useRef, useState, useMemo, useCallback, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Icosahedron, Sphere, Torus, Float, Edges, Html, QuadraticBezierLine } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useSystem } from '../../context/SystemContext.jsx';

/* ─── Visual constants ─── */
const ACCENT = '#0ea5e9';

// Effective visual status (includes AI phase from incidents)
const VIS_COLORS = {
  HEALTHY: '#10b981',
  DEGRADED: '#ef4444',
  UNREACHABLE: '#ef4444',
  CRASHED: '#ef4444',
  AI_ANALYZING: '#0ea5e9',
  AI_RECOVERING: '#0ea5e9',
  RESOLVED: '#10b981',
};

/* ─── Positions — spread wide ─── */
const SERVICE_POSITIONS = {
  'orchestrator': [0, 0, 0],
  'payment-service': [5.5, 3, -3],
  'auth-service': [-5.5, 3, -3],
  'inventory-service': [-5, -3.2, 2],
  'notification-service': [5, -3.2, 2],
};

const SERVICE_LABELS = {
  'orchestrator': 'Orchestrator',
  'payment-service': 'Payment API',
  'auth-service': 'Auth Service',
  'inventory-service': 'Inventory DB',
  'notification-service': 'Notification',
};

/* ─── Default camera (far out) ─── */
const DEFAULT_CAM_POS = new THREE.Vector3(0, 5, 30);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);

/* ─── Derive visual status — checks incidents for AI phase ─── */
function getVisualStatus(serviceStatus, incidents, serviceName) {
  // Check if there's an active AI incident for this service
  const activeIncident = incidents.find(
    i => i.serviceName === serviceName && ['ANALYZING', 'AWAITING_RECOVERY'].includes(i.status)
  );
  if (activeIncident) return 'AI_ANALYZING';

  const recoveringIncident = incidents.find(
    i => i.serviceName === serviceName && i.status === 'RECOVERING'
  );
  if (recoveringIncident) return 'AI_RECOVERING';

  return serviceStatus;
}

function getVisColor(visStatus) {
  return VIS_COLORS[visStatus] || VIS_COLORS.HEALTHY;
}

function formatPercent(value, decimals = 0) {
  const numericValue = Number(value || 0);

  if (numericValue > 0 && numericValue < 1) {
    return `${numericValue.toFixed(2)}%`;
  }

  if (numericValue < 10) {
    return `${numericValue.toFixed(Math.max(decimals, 1))}%`;
  }

  return `${numericValue.toFixed(decimals)}%`;
}

function formatLatency(value) {
  const numericValue = Number(value || 0);

  if (numericValue > 0 && numericValue < 10) {
    return `${numericValue.toFixed(1)}ms`;
  }

  return `${numericValue.toFixed(0)}ms`;
}

/* ─── Service Node ─── */
function ServiceNode({ data, isSelected, onSelect }) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef(null);
  const coreRef = useRef(null);
  const ring1Ref = useRef(null);
  const ring2Ref = useRef(null);

  const visStatus = data.visStatus;
  const color = getVisColor(visStatus);
  const isSick = visStatus !== 'HEALTHY';
  const isAI = visStatus === 'AI_ANALYZING' || visStatus === 'AI_RECOVERING';

  // Edge color: black for healthy, status color for sick
  const edgeLineColor = isSick ? color : '#1a1a2e';
  // Ring color: dark grey for healthy, blue for AI, red for degraded
  const ringColor = isSick ? color : '#374151';

  useFrame((state, delta) => {
    if (groupRef.current) {
      const s = hovered || isSelected ? 1.15 : 1.0;
      groupRef.current.scale.lerp(new THREE.Vector3(s, s, s), 0.1);
    }

    const speed = isAI ? 8 : isSick ? 5 : 1;
    if (ring1Ref.current) {
      ring1Ref.current.rotation.x += delta * speed * 0.15;
      ring1Ref.current.rotation.y += delta * speed * 0.2;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x -= delta * speed * 0.2;
      ring2Ref.current.rotation.z += delta * speed * 0.15;
    }

    if (coreRef.current) {
      const mat = coreRef.current.material;
      if (isAI) {
        mat.emissiveIntensity = 2 + Math.sin(state.clock.elapsedTime * 12) * 1;
      } else if (isSick) {
        mat.emissiveIntensity = 1.5 + Math.sin(state.clock.elapsedTime * 6) * 1;
      } else {
        mat.emissiveIntensity = 0.6;
      }
    }
  });

  const showPanels = hovered || isSelected;
  // Panels pull closer when zoomed so they stay in frame
  const px = isSelected ? 2.0 : 2.8;
  const chipStyle = {
    display: 'flex', alignItems: 'center', gap: 8,
    background: 'rgba(255,255,255,0.88)',
    backdropFilter: 'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    border: '1px solid #cbd5e1',
    borderRadius: 9999,
    padding: '6px 14px',
    boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
  };

  return (
    <group position={data.position}>
      <Float speed={1.5} rotationIntensity={0.3} floatIntensity={0.3}>
        <group
          ref={groupRef}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
          onClick={(e) => { e.stopPropagation(); onSelect(data); }}
        >
          {/* Outer shell — grey-white fill, black/colored edges */}
          <Icosahedron args={[data.isCenter ? 1.5 : 1.2, 1]}>
            <meshPhysicalMaterial
              color={isAI ? '#e0f2fe' : isSick ? '#fef2f2' : '#f0f1f5'}
              roughness={0.35}
              metalness={0.02}
              transmission={0.15}
              thickness={1.5}
              transparent
              opacity={0.92}
              wireframe={hovered || isSelected}
            />
            <Edges color={edgeLineColor} linewidth={hovered || isSelected ? 2 : 1.5} />
          </Icosahedron>

          {/* Inner core — glowing status indicator */}
          <Sphere ref={coreRef} args={[data.isCenter ? 0.5 : 0.35, 32, 32]}>
            <meshStandardMaterial
              color={data.isCenter ? ACCENT : color}
              emissive={data.isCenter ? ACCENT : color}
              emissiveIntensity={0.6}
              toneMapped={false}
            />
          </Sphere>

          {/* Tech rings — thick & visible on white */}
          <Torus ref={ring1Ref} args={[data.isCenter ? 1.9 : 1.6, 0.03, 16, 80]}>
            <meshBasicMaterial color={ringColor} transparent opacity={0.85} toneMapped={false} />
          </Torus>
          <Torus ref={ring2Ref} args={[data.isCenter ? 2.1 : 1.8, 0.03, 16, 80]} rotation={[Math.PI / 2, 0, 0]}>
            <meshBasicMaterial color={ringColor} transparent opacity={0.65} toneMapped={false} />
          </Torus>

          {isSick && (
            <pointLight color={color} intensity={isAI ? 3 : 2} distance={6} decay={2} />
          )}
        </group>
      </Float>

      {/* Name label */}
      <Html position={[0, data.isCenter ? 2.8 : 2.4, 0]} center zIndexRange={[100, 0]}>
        <div className="flex items-center gap-2 px-2.5 py-1">
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
          />
          <span className="font-sans text-[12px] font-semibold text-[#0f0f0f] whitespace-nowrap tracking-wide">
            {data.name}
          </span>
        </div>
      </Html>

      {/* Floating chip panels — on HOVER or click/zoom */}
      {showPanels && data.metrics && (
        <>
          {/* Error Rate — top-right */}
          <Html position={[px, isSelected ? 1.2 : 1.6, 0.5]} center zIndexRange={[100, 0]}>
            <div style={chipStyle}>
              <div style={{
                width: 7, height: 7, borderRadius: '50%',
                backgroundColor: data.metrics.err > 5 ? '#ef4444' : ACCENT,
                boxShadow: `0 0 6px ${data.metrics.err > 5 ? '#ef4444' : ACCENT}`,
              }} />
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>ERR</span>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, fontWeight: 700, color: data.metrics.err > 5 ? '#ef4444' : '#0f172a', whiteSpace: 'nowrap' }}>
                {formatPercent(data.metrics.err, 2)}
              </span>
            </div>
          </Html>

          {/* Latency — left */}
          <Html position={[-px, isSelected ? -0.4 : -0.6, 0.5]} center zIndexRange={[100, 0]}>
            <div style={chipStyle}>
              <div style={{
                width: 7, height: 7, borderRadius: '50%',
                backgroundColor: data.metrics.lat > 500 ? '#ef4444' : ACCENT,
                boxShadow: `0 0 6px ${data.metrics.lat > 500 ? '#ef4444' : ACCENT}`,
              }} />
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>LAT</span>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, fontWeight: 700, color: data.metrics.lat > 500 ? '#ef4444' : '#0f172a', whiteSpace: 'nowrap' }}>
                {formatLatency(data.metrics.lat)}
              </span>
            </div>
          </Html>

          {/* CPU — bottom-right */}
          <Html position={[px, isSelected ? -1.0 : -1.4, 0.5]} center zIndexRange={[100, 0]}>
            <div style={chipStyle}>
              <div style={{
                width: 7, height: 7, borderRadius: '50%',
                backgroundColor: data.metrics.cpu > 80 ? '#ef4444' : ACCENT,
                boxShadow: `0 0 6px ${data.metrics.cpu > 80 ? '#ef4444' : ACCENT}`,
              }} />
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>CPU</span>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, fontWeight: 700, color: data.metrics.cpu > 80 ? '#ef4444' : '#0f172a', whiteSpace: 'nowrap' }}>
                {formatPercent(data.metrics.cpu)}
              </span>
            </div>
          </Html>
        </>
      )}
    </group>
  );
}

/* ─── Connection Line ─── */
function ServiceConnection({ start, end, visStatus }) {
  const lineRef = useRef(null);
  const mid = useMemo(() => {
    const vStart = new THREE.Vector3(...start);
    const vEnd = new THREE.Vector3(...end);
    const vMid = vStart.clone().lerp(vEnd, 0.5);
    vMid.y += 1.5;
    return vMid;
  }, [start, end]);

  const isSick = visStatus !== 'HEALTHY';
  const isAI = visStatus === 'AI_ANALYZING' || visStatus === 'AI_RECOVERING';
  const lineColor = isSick ? getVisColor(visStatus) : '#1e293b';

  useFrame(() => {
    if (lineRef.current?.material) {
      lineRef.current.material.dashOffset -= isAI ? 0.06 : isSick ? 0.04 : 0.005;
    }
  });

  return (
    <QuadraticBezierLine
      ref={lineRef}
      start={start}
      end={end}
      mid={mid}
      color={lineColor}
      lineWidth={isSick ? 2.5 : 1.5}
      dashed
      dashScale={5}
      dashSize={1}
      gapSize={0.5}
    />
  );
}

/* ─── Camera Controller ─── */
function CameraController({ target }) {
  const { camera } = useThree();

  useFrame(() => {
    if (!target) {
      camera.position.lerp(DEFAULT_CAM_POS, 0.03);
      camera.lookAt(DEFAULT_CAM_TARGET);
      return;
    }
    const t = new THREE.Vector3(...target.position);
    const cameraTarget = t.clone().add(new THREE.Vector3(0, 1.5, 6));
    camera.position.lerp(cameraTarget, 0.04);
    camera.lookAt(t);
  });

  return null;
}

/* ─── Scene ─── */
function Scene({ serviceNodes, selectedNode, onSelectNode }) {
  const orchestrator = serviceNodes.find(s => s.id === 'orchestrator');

  return (
    <>
      <ambientLight intensity={1.2} />
      <directionalLight position={[8, 10, 5]} intensity={1.5} color="#ffffff" />
      <directionalLight position={[-5, 5, -3]} intensity={0.5} color="#e0f2fe" />
      <pointLight position={[0, 0, 5]} intensity={0.4} color={ACCENT} />

      <OrbitControls enableZoom={false} enablePan={false} enableRotate={false} />
      <CameraController target={selectedNode} />

      {serviceNodes.map(service => (
        <ServiceNode
          key={service.renderKey}
          data={service}
          isSelected={selectedNode?.id === service.id}
          onSelect={onSelectNode}
        />
      ))}

      {orchestrator && serviceNodes.filter(s => s.id !== 'orchestrator').map(service => (
        <ServiceConnection
          key={`conn-${service.renderKey}`}
          start={orchestrator.position}
          end={service.position}
          visStatus={service.visStatus}
        />
      ))}

      <EffectComposer>
        <Bloom luminanceThreshold={0.4} luminanceSmoothing={0.9} height={300} intensity={0.5} />
      </EffectComposer>
    </>
  );
}

/* ─── 2D Professional View — fixed layout matching reference ─── */
const NODE_2D_POSITIONS = {
  'orchestrator':         { x: 50, y: 48 },
  'auth-service':         { x: 25, y: 22 },
  'payment-service':      { x: 75, y: 22 },
  'inventory-service':    { x: 25, y: 76 },
  'notification-service': { x: 75, y: 76 },
};

function Topology2D({ serviceNodes }) {
  const [hoveredId, setHoveredId] = useState(null);
  const orchestrator = serviceNodes.find(s => s.id === 'orchestrator');

  return (
    <div className="w-full h-full relative bg-white overflow-hidden" style={{ paddingTop: 56 }}>
      {/* Dot grid */}
      <div className="absolute inset-0" style={{
        backgroundImage: 'radial-gradient(#e2e8f0 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        opacity: 0.5,
      }} />

      {/* SVG Connection lines */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ top: 0, left: 0 }}>
        {orchestrator && serviceNodes.filter(s => s.id !== 'orchestrator').map(service => {
          const oPos = NODE_2D_POSITIONS['orchestrator'];
          const sPos = NODE_2D_POSITIONS[service.id] || { x: 50, y: 50 };
          const isSick = service.visStatus !== 'HEALTHY';
          const isAI = service.visStatus === 'AI_ANALYZING' || service.visStatus === 'AI_RECOVERING';
          const lineColor = isAI ? '#0ea5e9' : isSick ? '#ef4444' : '#cbd5e1';

          return (
            <line
              key={`line-${service.id}`}
              x1={`${oPos.x}%`} y1={`${oPos.y}%`}
              x2={`${sPos.x}%`} y2={`${sPos.y}%`}
              stroke={lineColor}
              strokeWidth={isSick ? 2 : 1}
              strokeDasharray={isAI ? '6,4' : isSick ? '8,6' : '5,5'}
              strokeLinecap="round"
              opacity={0.7}
            >
              {(isSick || isAI) && (
                <animate attributeName="stroke-dashoffset" values="0;-20" dur={isAI ? '0.8s' : '1.5s'} repeatCount="indefinite" />
              )}
            </line>
          );
        })}
      </svg>

      {/* Nodes */}
      {serviceNodes.map(service => {
        const pos = NODE_2D_POSITIONS[service.id] || { x: 50, y: 50 };
        const isSick = service.visStatus !== 'HEALTHY';
        const isAI = service.visStatus === 'AI_ANALYZING' || service.visStatus === 'AI_RECOVERING';
        const color = getVisColor(service.visStatus);
        const isHovered = hoveredId === service.id;
        const isCenter = service.id === 'orchestrator';
        const nodeSize = isCenter ? 44 : 38;

        return (
          <div
            key={service.id}
            className="absolute flex flex-col items-center"
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: isHovered ? 20 : 10,
              cursor: 'pointer',
            }}
            onMouseEnter={() => setHoveredId(service.id)}
            onMouseLeave={() => setHoveredId(null)}
          >
            {/* Circle node */}
            <div
              className="rounded-full flex items-center justify-center transition-all duration-300 bg-white"
              style={{
                width: nodeSize,
                height: nodeSize,
                border: `2px solid ${color}`,
                boxShadow: isSick
                  ? `0 0 0 3px ${color}20, 0 2px 8px rgba(0,0,0,0.08)`
                  : '0 2px 8px rgba(0,0,0,0.06)',
                transform: isHovered ? 'scale(1.15)' : 'scale(1)',
              }}
            >
              <div
                className="rounded-full"
                style={{
                  width: nodeSize * 0.38,
                  height: nodeSize * 0.38,
                  backgroundColor: color,
                  boxShadow: `0 0 8px ${color}60`,
                  animation: isSick ? 'pulse 2s infinite' : 'none',
                }}
              />
            </div>

            {/* Label + Metric card */}
            <div
              className="mt-2 bg-white border border-[#e5e7eb] rounded-lg shadow-sm transition-all duration-200"
              style={{
                padding: service.metrics ? '8px 12px' : '6px 10px',
                transform: isHovered ? 'scale(1.04)' : 'scale(1)',
                boxShadow: isHovered ? '0 4px 16px rgba(0,0,0,0.1)' : '0 1px 4px rgba(0,0,0,0.04)',
                minWidth: service.metrics ? 130 : 'auto',
              }}
            >
              {/* Name */}
              <div className="flex items-center gap-1.5 mb-1">
                <div
                  className="w-[5px] h-[5px] rounded-full flex-shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="text-[11px] font-semibold text-[#0f0f0f] whitespace-nowrap">
                  {service.name}
                </span>
              </div>

              {/* Metrics */}
              {service.metrics && (
                <div className="font-mono text-[9px] text-[#94a3b8] flex flex-col gap-[3px]">
                  <div className="flex justify-between gap-4">
                    <span>ERR</span>
                    <span className={service.metrics.err > 5 ? 'text-[#ef4444] font-bold' : 'text-[#374151] font-medium'}>
                      {formatPercent(service.metrics.err, 2)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>LAT</span>
                    <span className={service.metrics.lat > 500 ? 'text-[#ef4444] font-bold' : 'text-[#374151] font-medium'}>
                      {formatLatency(service.metrics.lat)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>CPU</span>
                    <span className={service.metrics.cpu > 80 ? 'text-[#ef4444] font-bold' : 'text-[#374151] font-medium'}>
                      {formatPercent(service.metrics.cpu)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ─── Main Export ─── */
export default function ServiceMesh3D() {
  const { services, incidents, SERVICE_NAMES, lastUpdated } = useSystem();
  const [viewMode, setViewMode] = useState('3D');
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  const serviceNodes = useMemo(() => {
    const nodes = [{
      id: 'orchestrator',
      renderKey: `orchestrator-${lastUpdated || 'live'}`,
      name: 'Orchestrator',
      status: 'HEALTHY',
      visStatus: 'HEALTHY',
      position: SERVICE_POSITIONS['orchestrator'],
      isCenter: true,
      metrics: null,
    }];

    SERVICE_NAMES.forEach(name => {
      const svc = services[name];
      if (!svc) return;
      const visStatus = getVisualStatus(svc.status, incidents, name);
      nodes.push({
        id: name,
        renderKey: `${name}-${svc.timestamp || lastUpdated || 'live'}`,
        name: SERVICE_LABELS[name] || name,
        status: svc.status,
        visStatus,
        position: SERVICE_POSITIONS[name] || [0, 0, 0],
        isCenter: false,
        updatedAt: svc.timestamp || lastUpdated || null,
        metrics: {
          err: svc.errorRate,
          lat: svc.responseTime,
          cpu: svc.cpuPercent,
        },
      });
    });

    return nodes;
  }, [services, incidents, SERVICE_NAMES, lastUpdated]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? serviceNodes.find((node) => node.id === selectedNodeId) || null : null),
    [selectedNodeId, serviceNodes]
  );

  const handleNodeSelect = useCallback((data) => {
    setSelectedNodeId((previous) => (previous === data.id ? null : data.id));
  }, []);

  const handleReset = useCallback(() => setSelectedNodeId(null), []);

  return (
    <div className="bg-white border border-[#e5e7eb] rounded-[12px] p-0 relative overflow-hidden w-full shadow-sm" style={{ height: 540 }}>
      {/* Title */}
      <div className="absolute top-0 left-0 z-20 p-5 pointer-events-none">
        <h2 className="font-sans text-[14px] font-semibold text-[#0f0f0f] tracking-wide">
          <span className="text-[#d1d5db]">// </span>Live Infrastructure Topology
        </h2>
        <p className="font-mono text-[9px] text-[#9ca3af] mt-0.5">
          {viewMode === '3D'
            ? selectedNode ? `FOCUSED: ${selectedNode.name.toUpperCase()}` : 'CLICK NODE TO ZOOM · HOVER FOR METRICS'
            : '2D ORTHOGRAPHIC MAP · LIVE'}
        </p>
        {lastUpdated && (
          <p className="font-mono text-[9px] text-[#cbd5e1] mt-1">
            SYNC {new Date(lastUpdated).toLocaleTimeString('en-US', { hour12: false })}
          </p>
        )}
      </div>

      {/* Toggle + Legend */}
      <div className="absolute top-0 right-0 z-20 p-5 flex flex-col items-end gap-2">
        <div className="flex bg-white/80 backdrop-blur-sm border border-[#e5e7eb] rounded-lg p-1 shadow-sm pointer-events-auto">
          <button
            onClick={() => { setViewMode('2D'); setSelectedNodeId(null); }}
            className={`px-3 py-1 text-[9px] font-bold tracking-wider rounded-md transition-all border-none cursor-pointer ${
              viewMode === '2D' ? 'bg-[#0f0f0f] text-white' : 'bg-transparent text-[#9ca3af] hover:text-[#0f0f0f]'
            }`}
          >2D MAP</button>
          <button
            onClick={() => { setViewMode('3D'); setSelectedNodeId(null); }}
            className={`px-3 py-1 text-[9px] font-bold tracking-wider rounded-md transition-all border-none cursor-pointer ${
              viewMode === '3D' ? 'bg-[#0f0f0f] text-white' : 'bg-transparent text-[#9ca3af] hover:text-[#0f0f0f]'
            }`}
          >3D SPATIAL</button>
        </div>
        <div className="flex gap-1.5 pointer-events-none">
          {[
            { c: '#10b981', l: 'HEALTHY' },
            { c: '#ef4444', l: 'DEGRADED' },
            { c: '#0ea5e9', l: 'AI ACTION' },
          ].map(({ c, l }) => (
            <div key={l} className="font-mono text-[7px] border border-[#e5e7eb] rounded-[4px] px-1.5 py-0.5 bg-white/80 text-[#6b7280] flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} /> {l}
            </div>
          ))}
        </div>
      </div>

      {/* Back button */}
      {selectedNode && viewMode === '3D' && (
        <button onClick={handleReset}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto px-4 py-2 bg-white/90 backdrop-blur-md border border-[#e5e7eb] rounded-full shadow-lg text-[11px] font-semibold text-[#0f0f0f] cursor-pointer hover:bg-[#f1f5f9] transition-all flex items-center gap-2">
          <span className="text-[#9ca3af]">←</span> Back to overview
        </button>
      )}

      {/* Canvas */}
      {viewMode === '3D' ? (
        <Suspense fallback={
          <div className="w-full h-full flex items-center justify-center bg-white">
            <span className="font-mono text-[11px] text-[#9ca3af]">Initializing topology...</span>
          </div>
        }>
          <Canvas
            camera={{ position: [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z], fov: 32 }}
            className="w-full h-full"
            gl={{ antialias: true }}
            style={{ background: '#ffffff' }}
          >
            <Scene serviceNodes={serviceNodes} selectedNode={selectedNode} onSelectNode={handleNodeSelect} />
          </Canvas>
        </Suspense>
      ) : (
        <Topology2D serviceNodes={serviceNodes} />
      )}
    </div>
  );
}

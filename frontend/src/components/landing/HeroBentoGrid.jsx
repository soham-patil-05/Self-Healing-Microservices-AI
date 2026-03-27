import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts';
import { Activity, Brain, Zap, CheckCircle, AlertTriangle, Clock, ArrowRight } from 'lucide-react';
import MonoLabel from '../ui/MonoLabel.jsx';
import StatusDot from '../ui/StatusDot.jsx';

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

/* ─── Live Chart Cell ─── */
function LiveChartCell() {
  const [data, setData] = useState(() =>
    Array.from({ length: 20 }, (_, i) => ({ i, value: randomBetween(1, 8) }))
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setData(prev => [
        ...prev.slice(1),
        { i: prev[prev.length - 1].i + 1, value: randomBetween(0.5, 12) },
      ]);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="col-span-7 border border-[#e5e7eb] rounded-[12px] p-5 bg-white">
      <div className="flex items-center gap-2 mb-4">
        <StatusDot status="crashed" size={6} />
        <span className="font-mono text-[12px] text-[#374151] font-medium">Error Rate · Live</span>
        <span className="font-mono text-[10px] text-[#9ca3af] ml-auto">5s refresh</span>
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={data}>
          <YAxis hide domain={[0, 15]} />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#ef4444"
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={true}
            animationDuration={300}
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="flex items-center gap-4 mt-3">
        <span className="font-mono text-[10px] text-[#9ca3af]">THRESHOLD: 20%</span>
        <span className="font-mono text-[10px] text-[#ef4444]">CURRENT: {data[data.length - 1].value.toFixed(1)}%</span>
      </div>
    </div>
  );
}

/* ─── AI Typewriter Cell ─── */
function AITypewriterCell() {
  const lines = [
    '> Analyzing payment-service...',
    '> Correlating metrics with historical baselines...',
    '> Root cause: upstream timeout in dependency chain',
    '> Confidence: HIGH (0.94)',
    '> Action: RESTART (estimated recovery: 8s)',
    '> Executing recovery...',
    '> ✓ Service restored to healthy state',
  ];
  const [displayed, setDisplayed] = useState('');
  const [lineIndex, setLineIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);

  useEffect(() => {
    if (lineIndex >= lines.length) {
      const timeout = setTimeout(() => {
        setDisplayed('');
        setLineIndex(0);
        setCharIndex(0);
      }, 2500);
      return () => clearTimeout(timeout);
    }

    const currentLine = lines[lineIndex];
    if (charIndex <= currentLine.length) {
      const timeout = setTimeout(() => {
        setDisplayed(prev => {
          const built = lines.slice(0, lineIndex).join('\n') + (lineIndex > 0 ? '\n' : '') + currentLine.slice(0, charIndex);
          return built;
        });
        setCharIndex(c => c + 1);
      }, 25);
      return () => clearTimeout(timeout);
    } else {
      const timeout = setTimeout(() => {
        setLineIndex(l => l + 1);
        setCharIndex(0);
      }, 400);
      return () => clearTimeout(timeout);
    }
  }, [lineIndex, charIndex]);

  return (
    <div className="col-span-5 border border-[#e5e7eb] rounded-[12px] p-5 bg-white">
      <div className="flex items-center gap-2 mb-4">
        <Brain size={14} className="text-[#0ea5e9]" />
        <span className="font-mono text-[12px] text-[#374151] font-medium">AI Analysis Engine</span>
      </div>
      <div className="bg-[#fafafa] border-l-4 border-[#0ea5e9] rounded-r-[8px] p-4 min-h-[180px]">
        <pre className="font-mono text-[12px] text-[#374151] whitespace-pre-wrap m-0 leading-relaxed">{displayed}<span className="animate-pulse text-[#0ea5e9]">█</span></pre>
      </div>
    </div>
  );
}

/* ─── Recovery Timeline Cell ─── */
function RecoveryTimelineCell() {
  const steps = [
    { icon: AlertTriangle, label: 'Anomaly Detected', time: '12:04:22', status: 'done' },
    { icon: Brain, label: 'AI Analysis', time: '12:04:25', status: 'done' },
    { icon: Zap, label: 'Action Dispatched', time: '12:04:28', status: 'active' },
    { icon: CheckCircle, label: 'Service Healthy', time: '12:04:33', status: 'pending' },
  ];

  return (
    <div className="col-span-5 border border-[#e5e7eb] rounded-[12px] p-5 bg-white">
      <div className="flex items-center gap-2 mb-4">
        <Clock size={14} className="text-[#9ca3af]" />
        <span className="font-mono text-[12px] text-[#374151] font-medium">Recovery Timeline</span>
      </div>
      <div className="space-y-0">
        {steps.map((step, i) => {
          const Icon = step.icon;
          const isLast = i === steps.length - 1;
          return (
            <div key={i} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className={`w-[28px] h-[28px] rounded-full flex items-center justify-center border ${
                  step.status === 'done' ? 'bg-[#f0fdf4] border-[#10b981] text-[#10b981]' :
                  step.status === 'active' ? 'bg-[#f0f9ff] border-[#0ea5e9] text-[#0ea5e9]' :
                  'bg-[#f9fafb] border-[#e5e7eb] text-[#9ca3af]'
                }`}>
                  {step.status === 'active' ? (
                    <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 1.5, repeat: Infinity }}>
                      <Icon size={12} />
                    </motion.div>
                  ) : <Icon size={12} />}
                </div>
                {!isLast && <div className="w-px h-[24px] bg-[#e5e7eb]" />}
              </div>
              <div className="pb-4">
                <span className="font-sans text-[13px] text-[#0f0f0f] font-medium">{step.label}</span>
                <span className="font-mono text-[10px] text-[#9ca3af] ml-2">{step.time}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Architecture Diagram Cell ─── */
function ArchitectureDiagramCell() {
  const [failedService, setFailedService] = useState(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setFailedService('payment');
      setTimeout(() => setFailedService(null), 3000);
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const services = [
    { id: 'payment', label: 'payment-service', x: 0, y: 0 },
    { id: 'auth', label: 'auth-service', x: 1, y: 0 },
    { id: 'inventory', label: 'inventory-service', x: 0, y: 1 },
    { id: 'notification', label: 'notification-service', x: 1, y: 1 },
  ];

  return (
    <div className="col-span-7 border border-[#e5e7eb] rounded-[12px] p-5 bg-white">
      <div className="flex items-center gap-2 mb-4">
        <Activity size={14} className="text-[#9ca3af]" />
        <span className="font-mono text-[12px] text-[#374151] font-medium">Architecture · Live</span>
      </div>

      <div className="relative h-[200px]">
        {/* Central Orchestrator */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-[#e5e7eb] rounded-[8px] px-3 py-2 bg-white z-10">
          <div className="font-mono text-[10px] text-[#9ca3af]">// ORCHESTRATOR</div>
          <div className="font-sans text-[11px] text-[#0f0f0f] font-medium">Node.js</div>
        </div>

        {/* AI Engine */}
        <div className="absolute left-1/2 -translate-x-1/2 top-0 border border-[#0ea5e9] rounded-[8px] px-3 py-2 bg-[#f0f9ff]">
          <div className="font-mono text-[10px] text-[#0ea5e9]">AI ENGINE</div>
        </div>

        {/* Dashed line from AI to Orchestrator */}
        <div className="absolute left-1/2 top-[36px] w-px h-[40px] border-l border-dashed border-[#d1d5db]" />

        {/* Service boxes */}
        {services.map(svc => {
          const isFailed = failedService === svc.id;
          const left = svc.x === 0 ? '8%' : '70%';
          const top = svc.y === 0 ? '20%' : '68%';
          return (
            <motion.div
              key={svc.id}
              className={`absolute border rounded-[8px] px-3 py-2 bg-white ${
                isFailed ? 'border-[#ef4444]' : 'border-[#e5e7eb]'
              }`}
              style={{ left, top }}
              animate={isFailed ? { opacity: [1, 0.4, 1] } : { opacity: 1 }}
              transition={isFailed ? { duration: 0.8, repeat: Infinity } : {}}
            >
              <StatusDot status={isFailed ? 'crashed' : 'healthy'} size={5} className="inline-block mr-1" />
              <span className="font-mono text-[10px] text-[#374151]">{svc.label}</span>
            </motion.div>
          );
        })}

        {/* Connection dashes to center */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>
          <line x1="22%" y1="35%" x2="42%" y2="48%" stroke="#d1d5db" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="78%" y1="35%" x2="58%" y2="48%" stroke="#d1d5db" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="22%" y1="78%" x2="42%" y2="58%" stroke="#d1d5db" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="78%" y1="78%" x2="58%" y2="58%" stroke="#d1d5db" strokeWidth="1" strokeDasharray="4 3" />
        </svg>
      </div>
    </div>
  );
}

/* ─── Bento Grid Container ─── */
export default function HeroBentoGrid() {
  return (
    <section className="mt-[120px] max-w-[1280px] mx-auto px-6">
      <div className="mb-8">
        <h2 className="font-sans text-[36px] font-medium tracking-[-0.02em] text-[#0f0f0f] m-0">
          How the system works
        </h2>
        <MonoLabel className="mt-1 block">OBSERVE · DETECT · HEAL</MonoLabel>
      </div>
      <div className="grid grid-cols-12 gap-4">
        <LiveChartCell />
        <AITypewriterCell />
        <RecoveryTimelineCell />
        <ArchitectureDiagramCell />
      </div>
    </section>
  );
}

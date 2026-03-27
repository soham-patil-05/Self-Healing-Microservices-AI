import { NavLink, Outlet, useLocation } from 'react-router';
import { motion } from 'motion/react';
import { LayoutDashboard, Server, AlertTriangle, Brain, ClipboardList, Settings, Link2, KeyRound, Zap, Bell } from 'lucide-react';
import Logo from '../components/ui/Logo.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import { useSystem } from '../context/SystemContext.jsx';

const monitorNav = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/services', label: 'Services', icon: Server },
  { to: '/dashboard/incidents', label: 'Incidents', icon: AlertTriangle },
  { to: '/dashboard/ai-analysis', label: 'AI Analysis', icon: Brain },
];

const configNav = [
  { to: '#', label: 'Settings', icon: Settings },
  { to: '#', label: 'Integrations', icon: Link2 },
  { to: '#', label: 'API Keys', icon: KeyRound },
];

export default function DashboardLayout() {
  const { healingMode, setHealingMode, injectFailure, incidents, wsConnected, loading } = useSystem();
  const location = useLocation();

  const activeIncidents = incidents.filter(i => !['RESOLVED', 'RECOVERY_FAILED'].includes(i.status)).length;

  const pageTitle = location.pathname === '/dashboard' ? 'Overview'
    : location.pathname.includes('services') ? 'Services'
    : location.pathname.includes('incidents') ? 'Incidents'
    : location.pathname.includes('ai-analysis') ? 'AI Analysis'
    : 'Overview';

  const handleInject = () => {
    const services = ['payment-service', 'auth-service', 'inventory-service', 'notification-service'];
    const failures = ['CRASH', 'HIGH_ERROR_RATE', 'HIGH_LATENCY', 'CPU_SPIKE', 'MEMORY_PRESSURE'];
    injectFailure(
      services[Math.floor(Math.random() * services.length)],
      failures[Math.floor(Math.random() * failures.length)]
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#f9fafb]">
      {/* ─── Sidebar ─── */}
      <aside className="w-[220px] bg-white border-r border-[#e5e7eb] h-screen fixed left-0 top-0 flex flex-col shrink-0 z-20">
        {/* Logo */}
        <div className="h-[60px] px-4 flex items-center border-b border-[#f0f0f0] gap-2">
          <Logo size={22} />
          <div className="flex flex-col">
            <span className="font-sans font-medium text-[13px] tracking-[0.06em] uppercase text-[#0f0f0f]">SYNAPTIC</span>
            <span className="font-mono text-[8px] text-[#9ca3af]">// v2.4.1</span>
          </div>
        </div>

        {/* Monitor section */}
        <div className="px-4 mt-6 mb-2">
          <span className="font-mono text-[9px] text-[#9ca3af] tracking-[0.12em] uppercase">
            <span className="text-[#d1d5db]">// </span>MONITOR
          </span>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {monitorNav.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2 h-[36px] px-3 rounded-[6px] cursor-pointer no-underline transition-colors ${
                    isActive ? 'bg-[#f4f4f5] text-[#0f0f0f]' : 'text-[#374151] hover:bg-[#f9fafb]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={15} className={isActive ? 'text-[#0f0f0f]' : 'text-[#9ca3af]'} />
                    <span className="font-sans text-[13px]">{item.label}</span>
                    {item.label === 'Incidents' && activeIncidents > 0 && (
                      <span className="ml-auto bg-[#ef4444] text-white font-mono text-[9px] px-1.5 py-0.5 rounded-full">{activeIncidents}</span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Configure section */}
        <div className="px-4 mt-6 mb-2">
          <span className="font-mono text-[9px] text-[#9ca3af] tracking-[0.12em] uppercase">
            <span className="text-[#d1d5db]">// </span>CONFIGURE
          </span>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {configNav.map(item => {
            const Icon = item.icon;
            return (
              <a
                key={item.label}
                href="#"
                className="flex items-center gap-2 h-[36px] px-3 rounded-[6px] cursor-pointer text-[#374151] hover:bg-[#f9fafb] no-underline transition-colors"
              >
                <Icon size={15} className="text-[#9ca3af]" />
                <span className="font-sans text-[13px]">{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* User card at bottom */}
        <div className="mt-auto p-4 border-t border-[#f0f0f0]">
          <div className="flex items-center gap-2">
            <div className="w-[28px] h-[28px] bg-[#f4f4f5] rounded-full flex items-center justify-center font-sans text-[11px] font-medium text-[#374151]">
              JD
            </div>
            <div className="flex flex-col">
              <span className="font-sans text-[13px] text-[#0f0f0f]">Josh Doe</span>
              <span className="font-mono text-[10px] text-[#9ca3af]">SRE Engineer</span>
            </div>
            <StatusDot status="healthy" size={6} className="ml-auto" />
          </div>
        </div>
      </aside>

      {/* ─── Main Content ─── */}
      <div className="ml-[220px] flex-1 flex flex-col h-screen overflow-hidden">
        {/* Top bar */}
        <header className="h-[60px] border-b border-[#f0f0f0] flex items-center justify-between px-6 bg-white shrink-0">
          {/* Breadcrumb */}
          <span className="font-sans text-[14px] font-medium text-[#0f0f0f]">{pageTitle}</span>

          {/* Mode toggle */}
          <div className="flex items-center bg-[#f4f4f5] rounded-[6px] p-0.5">
            {['SUGGEST', 'AUTO'].map(mode => (
              <button
                key={mode}
                onClick={() => setHealingMode(mode)}
                className={`font-mono text-[11px] px-3 py-1 rounded-[4px] border-none cursor-pointer transition-colors ${
                  healingMode === mode
                    ? 'bg-[#0f0f0f] text-white'
                    : 'bg-transparent text-[#374151] hover:text-[#0f0f0f]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-3">
            <span className="font-mono text-[12px] text-[#9ca3af]">
              {loading ? 'Syncing...' : wsConnected ? 'WS live' : 'HTTP sync'}
            </span>
            <button className="relative w-[30px] h-[30px] flex items-center justify-center border border-[#e5e7eb] rounded-[6px] bg-white cursor-pointer">
              <Bell size={14} className="text-[#9ca3af]" />
              {activeIncidents > 0 && (
                <span className="absolute -top-1 -right-1 w-[14px] h-[14px] bg-[#ef4444] rounded-full text-white font-mono text-[8px] flex items-center justify-center">
                  {activeIncidents}
                </span>
              )}
            </button>
            <motion.button
              whileTap={{ x: [0, -4, 4, -4, 4, 0] }}
              transition={{ duration: 0.4 }}
              onClick={handleInject}
              className="flex items-center gap-1.5 border border-[#ef4444] text-[#ef4444] rounded-[6px] h-[30px] px-3 text-[12px] font-mono bg-white cursor-pointer hover:bg-[#ef4444] hover:text-white transition-colors"
            >
              <Zap size={12} /> Inject Failure
            </motion.button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

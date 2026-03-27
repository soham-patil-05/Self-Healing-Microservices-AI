import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import Logo from '../components/ui/Logo.jsx';
import MonoLabel from '../components/ui/MonoLabel.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import Button from '../components/ui/Button.jsx';
import TechBrackets from '../components/ui/TechBrackets.jsx';
import AnimatedCounter from '../components/ui/AnimatedCounter.jsx';
import HeroBentoGrid from '../components/landing/HeroBentoGrid.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] },
});

const stats = [
  { value: 30, prefix: '< ', suffix: 's', label: 'MEAN RECOVERY TIME' },
  { value: 99.97, suffix: '%', label: 'DETECTION ACCURACY', decimals: 2 },
  { value: 128, suffix: 'Q', label: 'QUBIT SIMULATION' },
  { value: 0.01, suffix: 'ms', label: 'ALERT LATENCY', decimals: 2 },
];

const techPills = ['Docker', 'Kubernetes', 'Prometheus', 'Grafana', 'Kafka', 'Node.js'];

const footerLinks = {
  Product: ['Overview', 'Features', 'Pricing', 'Changelog', 'Status'],
  Developers: ['Documentation', 'API Reference', 'SDKs', 'Examples', 'Community'],
  Company: ['About', 'Blog', 'Careers', 'Press', 'Contact'],
};

export default function LandingPage() {
  return (
    <PageTransition>
      <div className="min-h-screen bg-white">
        <Navbar />
        <HeroSection />
        <HeroBentoGrid />
        <IntegrationStrip />
        <FinalCTA />
        <Footer />
      </div>
    </PageTransition>
  );
}

/* ─── Navbar ─── */
function Navbar() {
  const links = ['Overview', 'Architecture', 'Simulation', 'Docs'];
  const [active, setActive] = useState('Overview');

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 h-[60px] bg-white/80 backdrop-blur-md border-b border-[#f0f0f0]">
      <div className="max-w-[1280px] mx-auto px-6 h-full flex items-center justify-between">
        {/* Left */}
        <div className="flex items-center gap-3">
          <Logo size={28} />
          <div className="flex flex-col">
            <span className="font-sans font-medium text-[15px] tracking-[0.08em] uppercase text-[#0f0f0f]">SYNAPTIC</span>
            <span className="font-mono text-[9px] text-[#9ca3af]">// v2.4.1-stable</span>
          </div>
        </div>

        {/* Center */}
        <div className="flex items-center gap-6">
          {links.map(link => (
            <button
              key={link}
              onClick={() => setActive(link)}
              className={`font-sans text-[14px] cursor-pointer bg-transparent border-none ${
                active === link
                  ? 'text-[#0f0f0f] underline underline-offset-4 decoration-1'
                  : 'text-[#374151]'
              }`}
            >
              <span className="text-[#d1d5db]">// </span>{link}
            </button>
          ))}
        </div>

        {/* Right */}
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 bg-transparent border-none cursor-pointer font-sans text-[13px] text-[#374151]">
            <StatusDot status="healthy" size={8} />
            Status: Nominal
          </button>
          <Link to="/dashboard">
            <Button variant="primary" size="sm">
              Launch Dashboard <ArrowRight size={13} />
            </Button>
          </Link>
        </div>
      </div>
    </nav>
  );
}

/* ─── Hero ─── */
function HeroSection() {
  return (
    <section className="relative min-h-screen pt-[160px]">
      {/* Dot grid background */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle, #e5e7eb 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          opacity: 0.05,
        }}
      />

      <div className="relative max-w-[1280px] mx-auto px-6 flex flex-col gap-[20px]">
        {/* Overline */}
        <motion.div {...fadeUp(0)}>
          <MonoLabel>AUTONOMOUS INFRASTRUCTURE RECOVERY SYSTEM</MonoLabel>
        </motion.div>

        {/* Heading */}
        <div>
          <motion.h1 {...fadeUp(0.12)} className="font-sans font-medium text-[72px] text-[#0f0f0f] tracking-[-0.03em] leading-[1.05] m-0">
            Microservices that
          </motion.h1>
          <motion.div {...fadeUp(0.24)} className="flex items-center gap-4">
            <h1 className="font-sans font-light text-[88px] text-[#0f0f0f] tracking-[-0.04em] leading-[1.05] m-0">
              heal themselves
            </h1>
            <span className="inline-flex items-center h-[22px] px-2 rounded-[4px] bg-[#f0f9ff] border border-[#bae6fd] text-[#0369a1] font-mono text-[10px] font-medium whitespace-nowrap">
              AI-POWERED
            </span>
          </motion.div>
        </div>

        {/* Description */}
        <motion.p {...fadeUp(0.36)} className="font-sans text-[17px] text-[#6b7280] max-w-[520px] leading-[1.7] m-0">
          Zero-touch failure recovery powered by large language models. Detects anomalies in real time, performs root cause analysis, and applies targeted remediation — all within 30 seconds.
        </motion.p>

        {/* CTA Row */}
        <motion.div {...fadeUp(0.48)} className="flex items-center gap-3">
          <Link to="/dashboard">
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className="h-[42px] px-5 rounded-[8px] bg-[#0f0f0f] text-white font-sans text-[14px] font-medium border-none cursor-pointer inline-flex items-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(0,0,0,0.3)]"
            >
              Open Dashboard
              <motion.span whileHover={{ x: 3 }} transition={{ type: 'spring', stiffness: 400 }}>
                <ArrowRight size={15} />
              </motion.span>
            </motion.button>
          </Link>
          <button className="relative h-[42px] px-5 rounded-[8px] bg-transparent border border-[#e5e7eb] text-[#374151] font-sans text-[14px] font-medium cursor-pointer">
            <TechBrackets size={6} color="#d1d5db" offset={-2} />
            View Architecture
          </button>
        </motion.div>

        {/* Sub-CTA text */}
        <motion.div {...fadeUp(0.56)}>
          <span className="font-mono text-[11px] text-[#9ca3af]">
            // No credit card required · Self-hosted · MIT License
          </span>
        </motion.div>

        {/* Stats Strip */}
        <motion.div
          {...fadeUp(0.64)}
          className="flex gap-4 mt-[80px]"
        >
          {stats.map((stat, i) => (
            <div key={i} className="relative w-[200px] border border-[#e5e7eb] rounded-[10px] p-4 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
              <TechBrackets size={6} color="#e5e7eb" />
              <div className="font-sans text-[32px] font-semibold text-[#0f0f0f]">
                {stat.prefix}<AnimatedCounter value={stat.value} decimals={stat.decimals || 0} />{stat.suffix}
              </div>
              <div className="font-mono text-[10px] text-[#9ca3af] tracking-[0.1em] uppercase mt-1">
                {stat.label}
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Integration Strip ─── */
function IntegrationStrip() {
  return (
    <section className="mt-[100px] overflow-hidden">
      <div className="text-center mb-6">
        <span className="font-mono text-[11px] text-[#9ca3af] tracking-[0.15em] uppercase">
          <span className="text-[#d1d5db]">// </span>COMPATIBLE WITH
        </span>
      </div>
      <div className="relative">
        <motion.div
          className="flex gap-3 whitespace-nowrap"
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
        >
          {[...techPills, ...techPills, ...techPills, ...techPills].map((tech, i) => (
            <span key={i} className="inline-flex items-center border border-[#e5e7eb] rounded-[6px] px-3 h-[28px] text-[13px] font-sans text-[#374151] shrink-0">
              {tech}
            </span>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Final CTA ─── */
function FinalCTA() {
  return (
    <section className="mt-[120px] mb-[120px] max-w-[1280px] mx-auto px-6">
      <div className="relative border border-[#e5e7eb] rounded-[16px] p-[80px] bg-[#fafafa] text-center">
        <TechBrackets size={8} color="#e5e7eb" offset={8} />
        <h2 className="font-sans text-[48px] font-normal tracking-[-0.03em] text-[#0f0f0f] m-0">
          Your infrastructure,<br />finally self-aware.
        </h2>
        <p className="font-mono text-[13px] text-[#9ca3af] mt-4 mb-8">
          Deploy in minutes. Watch it learn. Let it heal.
        </p>
        <div className="flex items-center justify-center gap-3">
          <Link to="/dashboard">
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className="h-[42px] px-5 rounded-[8px] bg-[#0f0f0f] text-white font-sans text-[14px] font-medium border-none cursor-pointer inline-flex items-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(0,0,0,0.3)]"
            >
              Open Dashboard <ArrowRight size={15} />
            </motion.button>
          </Link>
          <button className="relative h-[42px] px-5 rounded-[8px] bg-transparent border border-[#e5e7eb] text-[#374151] font-sans text-[14px] font-medium cursor-pointer">
            <TechBrackets size={6} color="#d1d5db" offset={-2} />
            Read Documentation
          </button>
        </div>
        <p className="font-mono text-[11px] text-[#9ca3af] mt-6">
          // 100% open source · Apache 2.0 licensed
        </p>
      </div>
    </section>
  );
}

/* ─── Footer ─── */
function Footer() {
  return (
    <footer className="border-t border-[#f0f0f0] py-12">
      <div className="max-w-[1280px] mx-auto px-6">
        <div className="grid grid-cols-4 gap-8">
          {/* Col 1 */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Logo size={20} />
              <span className="font-sans font-medium text-[13px] tracking-[0.06em] uppercase">SYNAPTIC</span>
            </div>
            <p className="font-sans text-[13px] text-[#6b7280] leading-relaxed mb-3">
              Autonomous infrastructure recovery for the modern cloud.
            </p>
            <span className="font-mono text-[10px] text-[#9ca3af]">// SYNAPTIC LABS v2.4</span>
          </div>
          {/* Cols 2–4 */}
          {Object.entries(footerLinks).map(([title, links]) => (
            <div key={title}>
              <h4 className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-4">{title}</h4>
              <ul className="list-none p-0 m-0 space-y-2">
                {links.map(link => (
                  <li key={link}>
                    <a href="#" className="font-sans text-[14px] text-[#6b7280] no-underline hover:text-[#0f0f0f] transition-colors">{link}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-10 pt-6 border-t border-[#f0f0f0]">
          <span className="font-mono text-[11px] text-[#9ca3af]">© 2025 Synaptic Labs</span>
          <div className="flex items-center gap-4">
            {['Privacy', 'Terms', 'Status'].map(link => (
              <a key={link} href="#" className="font-mono text-[11px] text-[#9ca3af] no-underline hover:text-[#374151] transition-colors">{link}</a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

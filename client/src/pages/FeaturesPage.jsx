import React from 'react';
import { motion } from 'framer-motion';

const FeatureCard = ({ title, description, icon, accentColor, accentBg, index }) => (
  <motion.div
    initial={{ opacity: 0, y: 24 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ delay: index * 0.08, duration: 0.4, ease: 'easeOut' }}
    className="bg-paper border border-grid/25 p-8 hover:border-forest/40 transition-all duration-200 group relative"
  >
    {/* Accent bar on hover */}
    <div
      className="absolute top-0 left-0 w-0 group-hover:w-full h-px transition-all duration-200"
      style={{ background: accentColor }}
    />

    {/* Icon */}
    <div
      className="w-12 h-12 flex items-center justify-center text-2xl mb-6 border border-grid/15"
      style={{ background: accentBg }}
    >
      {icon}
    </div>

    <h3
      className="font-grotesk font-bold text-xl mb-3"
      style={{ color: '#1A3C2B', letterSpacing: '-0.02em' }}
    >
      {title}
    </h3>
    <p
      className="font-sans text-sm leading-relaxed"
      style={{ color: '#3A3A38', opacity: 0.85 }}
    >
      {description}
    </p>
  </motion.div>
);

const FeaturesPage = () => {
  const features = [
    {
      title: 'AI Code Analysis',
      description:
        'Our advanced AI engine performs senior-level architectural reviews in under 3 seconds. It prioritizes functional logic over styling, ensuring your core business logic is sound.',
      icon: '🧠',
      accentColor: '#1A3C2B',
      accentBg: 'rgba(26,60,43,0.08)',
    },
    {
      title: 'Security & Vulnerability',
      description:
        'Automatic detection of SQLi, XSS, Buffer Overflows and 200+ security patterns. We evaluate the complete security posture of your entire application, not just isolated snippets.',
      icon: '🔐',
      accentColor: '#FF8C69',
      accentBg: 'rgba(255,140,105,0.08)',
    },
    {
      title: 'Performance Metrics',
      description:
        'Real-time Time and Space complexity analysis with technical justifications. Optimize your Big-O efficiency while you write, not after you deploy to production.',
      icon: '📊',
      accentColor: '#9EFFBF',
      accentBg: 'rgba(158,255,191,0.12)',
    },
    {
      title: 'One-Click Auto Fix',
      description:
        'Generate instant patches for detected bugs with detailed explanations. High-quality code injection directly into your editor, saving hours of manual debugging time.',
      icon: '⚡',
      accentColor: '#F4D35E',
      accentBg: 'rgba(244,211,94,0.10)',
    },
    {
      title: 'Multi-Language Support',
      description:
        'Supports 40+ languages with environment-aware analysis. Our language mismatch detection ensures you are always analyzing the right syntax for your specific project.',
      icon: '🌐',
      accentColor: '#1A3C2B',
      accentBg: 'rgba(26,60,43,0.06)',
    },
    {
      title: 'Strict Functional Focus',
      description:
        'Debugify ignores naming conventions and style preferences to focus solely on what matters: code that works, does not crash, and is secure in production environments.',
      icon: '🎯',
      accentColor: '#FF8C69',
      accentBg: 'rgba(255,140,105,0.06)',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-16"
      >
        <div className="flex items-center gap-3 mb-5">
          <span className="font-mono text-2xs tracking-widest text-forest">CAPABILITIES</span>
          <div className="flex-1 h-px bg-grid/15 max-w-xs" />
        </div>

        <h1
          className="font-grotesk font-bold mb-5"
          style={{ color: '#1A3C2B', fontSize: 'clamp(36px, 5vw, 60px)', letterSpacing: '-0.04em', lineHeight: 0.95 }}
        >
          Built for High-Velocity<br />Engineering.
        </h1>
        <p
          className="font-sans text-lg leading-relaxed max-w-2xl"
          style={{ color: '#3A3A38', opacity: 0.75 }}
        >
          Every tool you need to ship clean, secure, and production-ready code — powered by
          state-of-the-art AI that acts like a senior engineer reviewing every line.
        </p>
      </motion.div>

      {/* Feature grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-0 border border-grid/20">
        {features.map((f, i) => (
          <div
            key={i}
            className={`${i % 3 !== 2 ? 'border-r border-grid/15' : ''} ${i < 3 ? 'border-b border-grid/15' : ''}`}
          >
            <FeatureCard {...f} index={i} />
          </div>
        ))}
      </div>

      {/* Bottom CTA block */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4 }}
        className="mt-20 border border-forest/25 bg-forest p-12 relative overflow-hidden"
      >
        {/* Subtle grid overlay inside dark block */}
        <div
          className="absolute inset-0 opacity-5 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(247,247,245,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(247,247,245,0.4) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative z-10 text-center">
          <div className="font-mono text-2xs tracking-widest text-mint/70 mb-4">
            <span className="status-pulse inline-block w-1.5 h-1.5 bg-mint mr-2" />
            SYSTEM READY
          </div>
          <h2
            className="font-grotesk font-bold text-paper mb-5"
            style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
          >
            Experience 10x Faster<br />Development.
          </h2>
          <p className="font-sans text-paper/65 mb-10 max-w-xl mx-auto leading-relaxed">
            Debugify is not just a linter. It is an automated senior engineer that reviews every
            line of code as you write it — catching bugs before they reach production.
          </p>
          <button className="px-8 py-3 bg-mint text-forest font-mono text-xs tracking-widest hover:bg-[#7EE8A0] transition-colors duration-150">
            TRY DEBUGIFY NOW — FREE →
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default FeaturesPage;

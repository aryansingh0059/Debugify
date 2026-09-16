import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const DocSection = ({ title, content, index }) => {
  const [open, setOpen] = useState(true);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.08, duration: 0.4, ease: 'easeOut' }}
      className="border border-grid/20 bg-paper mb-4"
    >
      {/* Section header */}
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-5 hover:bg-grid/[0.03] transition-colors duration-150 group"
      >
        <div className="flex items-center gap-4">
          <div className="w-1 h-6 bg-forest flex-shrink-0" />
          <h3
            className="font-grotesk font-bold text-left"
            style={{ color: '#1A3C2B', fontSize: 20, letterSpacing: '-0.02em' }}
          >
            {title}
          </h3>
        </div>
        <span
          className="font-mono text-xs text-forest/50 transition-transform duration-200 flex-shrink-0"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
          ▾
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div
              className="px-6 pb-6 pt-1 font-sans text-sm leading-relaxed space-y-4"
              style={{ color: '#3A3A38' }}
            >
              {content}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

const DocsPage = () => {
  const sections = [
    {
      title: 'Getting Started',
      content: (
        <>
          <p style={{ opacity: 0.85 }}>
            Debugify is designed to be plug-and-play. No configuration files or complex setup required.
            Simply open the platform and start reviewing code immediately.
          </p>
          <ol
            className="list-decimal list-inside space-y-3 mt-4 p-5 border border-grid/15"
            style={{ background: '#FFFFFF', color: '#3A3A38' }}
          >
            {[
              'Paste your code snippet into the high-performance editor.',
              'Select the target environment (Language) from the dropdown.',
              <>Click <strong style={{ color: '#1A3C2B' }}>"Review My Code"</strong> to initiate the AI analysis.</>,
              'Apply the recommended fixes with a single click.',
            ].map((item, i) => (
              <li key={i} className="font-sans text-sm leading-relaxed" style={{ color: '#3A3A38', opacity: 0.9 }}>
                {item}
              </li>
            ))}
          </ol>
        </>
      ),
    },
    {
      title: 'Strict Analysis Rules',
      content: (
        <>
          <p style={{ opacity: 0.85 }}>
            Unlike traditional linters, Debugify focuses on <strong style={{ color: '#1A3C2B' }}>functional integrity</strong>.
            We prioritize bugs that actually break software:
          </p>
          <ul className="list-disc list-inside space-y-2 mt-3" style={{ opacity: 0.85 }}>
            <li>Memory leaks and buffer overflows.</li>
            <li>Logic flaws and edge-case failures.</li>
            <li>Security vulnerabilities (SQLi, XSS, etc.).</li>
            <li>Undefined behavior and race conditions.</li>
          </ul>
          <div
            className="mt-4 p-4 border-l-2 text-sm"
            style={{ borderColor: '#F4D35E', background: 'rgba(244,211,94,0.08)', color: '#3A3A38', opacity: 1 }}
          >
            <span className="font-mono text-2xs tracking-widest" style={{ color: '#1A3C2B' }}>NOTE — </span>
            We ignore code style preferences, naming conventions, and cosmetic issues to keep your
            feedback actionable and focused on real problems.
          </div>
        </>
      ),
    },
    {
      title: 'Complexity Metrics',
      content: (
        <>
          <p style={{ opacity: 0.85 }}>
            Our AI calculates Big-O complexity for every submission, giving you clear performance
            insights alongside any bugs or security findings.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            {[
              { label: 'Time Complexity', desc: 'Estimation of how execution time grows with input size.' },
              { label: 'Space Complexity', desc: 'Estimation of auxiliary memory usage relative to input.' },
            ].map(({ label, desc }) => (
              <div
                key={label}
                className="p-4 border border-grid/20"
                style={{ background: '#FFFFFF' }}
              >
                <span className="font-mono text-xs tracking-widest font-bold block mb-2" style={{ color: '#1A3C2B' }}>
                  {label.toUpperCase()}
                </span>
                <p className="font-sans text-sm" style={{ color: '#3A3A38', opacity: 0.85 }}>{desc}</p>
              </div>
            ))}
          </div>
        </>
      ),
    },
    {
      title: 'Supported Environments',
      content: (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 mt-2">
          {['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift'].map((lang) => (
            <div
              key={lang}
              className="p-2.5 text-center border border-grid/20 hover:border-forest/40 hover:bg-forest hover:text-paper transition-all duration-150 cursor-pointer"
              style={{ background: '#FFFFFF' }}
            >
              <span className="font-mono text-xs tracking-wide" style={{ color: '#1A3C2B' }}>{lang}</span>
            </div>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-6 py-16">

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-14"
      >
        <div className="flex items-center gap-3 mb-5">
          <span className="font-mono text-2xs tracking-widest text-forest">DOCUMENTATION</span>
          <div className="flex-1 h-px bg-grid/15 max-w-xs" />
        </div>

        <h1
          className="font-grotesk font-bold mb-5"
          style={{ color: '#1A3C2B', fontSize: 'clamp(36px, 5vw, 60px)', letterSpacing: '-0.04em', lineHeight: 0.95 }}
        >
          Documentation<br />Center.
        </h1>
        <p
          className="font-sans text-lg leading-relaxed max-w-2xl"
          style={{ color: '#3A3A38', opacity: 0.75 }}
        >
          Master the Debugify engine. Learn how to interpret AI feedback and integrate our
          scanning into your daily development workflow.
        </p>
      </motion.div>

      {/* Sections */}
      <div>
        {sections.map((s, i) => (
          <DocSection key={i} {...s} index={i} />
        ))}
      </div>

      {/* Quick reference */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4 }}
        className="mt-12 border border-grid/20 p-8"
        style={{ background: '#FFFFFF' }}
      >
        <div className="font-mono text-2xs tracking-widest text-forest mb-4">QUICK REFERENCE</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            { label: 'REVIEW ENDPOINT', val: 'POST /api/review' },
            { label: 'MAX CODE LENGTH', val: '50,000 chars' },
            { label: 'RESPONSE TIME',   val: '< 3 seconds' },
          ].map(({ label, val }) => (
            <div key={label}>
              <div className="font-mono text-2xs tracking-widest mb-1" style={{ color: '#1A3C2B', opacity: 0.6 }}>{label}</div>
              <div className="font-grotesk font-bold text-lg" style={{ color: '#1A3C2B' }}>{val}</div>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

export default DocsPage;

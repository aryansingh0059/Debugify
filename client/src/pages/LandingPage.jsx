import React, { useState, useEffect, useRef } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';

/* ─── Reusable Primitives ─────────────────────────────────────────────────── */

const SectionLabel = ({ number, text }) => (
  <div className="flex items-center gap-3 mb-6">
    <span className="font-mono text-2xs tracking-widest text-grid/35">{number} /</span>
    <span className="font-mono text-2xs tracking-widest text-grid/50 uppercase">{text}</span>
    <div className="flex-1 h-px bg-grid/15" />
  </div>
);

const StatusBadge = ({ color, text }) => {
  const colors = {
    green:  { dot: '#9EFFBF', text: '#1A3C2B' },
    coral:  { dot: '#FF8C69', text: '#3A3A38' },
    gold:   { dot: '#F4D35E', text: '#3A3A38' },
    mint:   { dot: '#9EFFBF', text: '#3A3A38' },
  };
  const c = colors[color] || colors.green;
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-grid/15 bg-paper">
      <span className="status-pulse w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: c.dot }} />
      <span className="font-mono text-2xs tracking-widest" style={{ color: c.text }}>{text}</span>
    </div>
  );
};

/* ─── Code Editor Component ───────────────────────────────────────────────── */
const CodeEditorPanel = ({ title, filename, lines, compact = false }) => (
  <div className="bg-dark-editor border border-grid/20 overflow-hidden">
    {/* Window chrome */}
    <div className="flex items-center justify-between px-4 py-2 border-b border-white/5 bg-black/20">
      <div className="flex items-center gap-2">
        <div className="flex gap-1.5">
          {['#FF5F56','#FFBD2E','#27C93F'].map((c,i) => (
            <div key={i} className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />
          ))}
        </div>
        <span className="font-mono text-2xs text-code-secondary ml-2">{title}</span>
      </div>
      <span className="font-mono text-2xs text-code-secondary">{filename}</span>
    </div>
    {/* Code */}
    <div className={`${compact ? 'p-4' : 'p-5'} code-editor-scroll`}>
      {lines.map((line, i) => (
        <div key={i} className="flex gap-4 items-start group">
          <span className="font-mono text-[11px] text-code-secondary/40 w-5 flex-shrink-0 text-right select-none mt-0.5">
            {i + 1}
          </span>
          <div className={`font-mono text-[13px] leading-7 flex-1 ${line.highlight === 'error' ? 'syn-error px-1 -mx-1' : ''}`}>
            {line.content}
          </div>
          {line.marker && (
            <div className={`flex-shrink-0 mt-1 px-2 py-0.5 font-mono text-[10px] border ${
              line.marker === 'error'   ? 'border-coral/40 text-coral bg-coral/10' :
              line.marker === 'warning' ? 'border-gold/40 text-gold bg-gold/10' :
              'border-mint/40 text-mint bg-mint/10'
            }`}>
              {line.markerText}
            </div>
          )}
        </div>
      ))}
    </div>
  </div>
);

/* ─── AI Review Panel ─────────────────────────────────────────────────────── */
const ReviewResultPanel = ({ onApplyFix }) => {
  const [fixed, setFixed] = useState(false);
  return (
    <div className="bg-paper border border-grid/20 overflow-hidden">
      <div className="px-4 py-3 border-b border-grid/15 flex items-center justify-between">
        <span className="font-mono text-2xs tracking-widest text-forest font-bold">AI REVIEW RESULTS</span>
        <StatusBadge color="green" text="ONLINE" />
      </div>

      {/* Bug card */}
      <div className="p-4 border-b border-grid/10">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-1.5 h-1.5 bg-coral flex-shrink-0" />
          <span className="font-mono text-2xs tracking-widest text-coral">BUG DETECTED</span>
          <div className="ml-auto px-1.5 py-0.5 bg-coral/10 border border-coral/30">
            <span className="font-mono text-[10px] text-coral tracking-wider">HIGH</span>
          </div>
        </div>
        <p className="font-mono text-xs text-grid/70 mb-3">Array index out of bounds — loop accesses <code className="text-coral">items[items.length]</code> which is undefined.</p>
        <div className="bg-dark-editor p-3 border border-grid/15 mb-3">
          <div className="font-mono text-2xs text-code-secondary mb-1.5 tracking-widest">EXPLANATION</div>
          <p className="font-mono text-xs text-code-primary/70 leading-relaxed">Loop condition <span className="text-coral">i &lt;= items.length</span> is incorrect. The last valid index is <span className="text-mint">items.length - 1</span>.</p>
        </div>
        <div className="bg-dark-editor p-3 border border-grid/15 mb-3">
          <div className="font-mono text-2xs text-code-secondary mb-1.5 tracking-widest">SUGGESTED FIX</div>
          <code className="font-mono text-sm text-mint">i &lt; items.length</code>
        </div>
        {!fixed ? (
          <button
            onClick={() => setFixed(true)}
            className="w-full py-2 bg-forest text-paper font-mono text-2xs tracking-widest hover:bg-forest-light transition-colors duration-150"
          >
            APPLY FIX →
          </button>
        ) : (
          <div className="flex items-center gap-2 py-2 px-3 bg-mint/10 border border-mint/30">
            <div className="w-1.5 h-1.5 bg-mint" />
            <span className="font-mono text-2xs tracking-widest text-forest">FIX APPLIED — CODE VERIFIED</span>
          </div>
        )}
      </div>

      {/* Health score */}
      <div className="p-4">
        <div className="font-mono text-2xs tracking-widest text-grid/40 mb-3">CODE HEALTH</div>
        <div className="flex items-end gap-4">
          <div>
            <div className="font-grotesk font-bold text-3xl text-forest">{fixed ? '10' : '6'}<span className="text-lg text-grid/30">/10</span></div>
            <div className="font-mono text-2xs text-grid/40 tracking-widest mt-1">{fixed ? 'EXCELLENT' : 'NEEDS REVIEW'}</div>
          </div>
          <div className="flex-1 space-y-1.5">
            {[
              { label: 'BUG SEVERITY', val: fixed ? 100 : 20, color: fixed ? '#9EFFBF' : '#FF8C69' },
              { label: 'LOGIC',        val: 75, color: '#F4D35E' },
              { label: 'PERFORMANCE',  val: 90, color: '#9EFFBF' },
            ].map(({ label, val, color }) => (
              <div key={label}>
                <div className="flex justify-between mb-0.5">
                  <span className="font-mono text-[9px] text-grid/35 tracking-widest">{label}</span>
                  <span className="font-mono text-[9px]" style={{ color }}>{val}%</span>
                </div>
                <div className="h-0.5 bg-grid/10">
                  <div className="h-full transition-all duration-500" style={{ width: `${val}%`, background: color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── Counter Component ───────────────────────────────────────────────────── */
const Counter = ({ target, suffix = '', prefix = '' }) => {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });

  useEffect(() => {
    if (!inView) return;
    const duration = 1800;
    const steps = 60;
    const increment = target / steps;
    let current = 0;
    const timer = setInterval(() => {
      current = Math.min(current + increment, target);
      setCount(Math.floor(current));
      if (current >= target) clearInterval(timer);
    }, duration / steps);
    return () => clearInterval(timer);
  }, [inView, target]);

  return (
    <span ref={ref}>{prefix}{count}{suffix}</span>
  );
};

/* ─── AI Network Graph ────────────────────────────────────────────────────── */
const AINetworkGraph = () => {
  const nodes = [
    { label: 'BUGS',        angle: 0   },
    { label: 'SECURITY',    angle: 72  },
    { label: 'PERFORMANCE', angle: 144 },
    { label: 'QUALITY',     angle: 216 },
    { label: 'TESTING',     angle: 288 },
  ];
  const r = 110;

  return (
    <div className="flex items-center justify-center py-8">
      <svg width="320" height="320" viewBox="0 0 320 320" className="overflow-visible">
        {/* Outer orbit ring */}
        <circle cx="160" cy="160" r={r} fill="none" stroke="rgba(58,58,56,0.12)" strokeWidth="1" strokeDasharray="4 8" />
        {/* Inner ring */}
        <circle cx="160" cy="160" r="50" fill="none" stroke="rgba(26,60,43,0.15)" strokeWidth="1" />

        <g className="orbit-ring" style={{ transformOrigin: '160px 160px' }}>
          {nodes.map(({ label, angle }) => {
            const rad = (angle * Math.PI) / 180;
            const x = 160 + r * Math.sin(rad);
            const y = 160 - r * Math.cos(rad);
            return (
              <g key={label}>
                <line x1="160" y1="160" x2={x} y2={y} stroke="rgba(26,60,43,0.2)" strokeWidth="1" />
                <circle cx={x} cy={y} r="6" fill="#1A3C2B" />
                <circle cx={x} cy={y} r="3" fill="#9EFFBF" className="status-pulse" />
              </g>
            );
          })}
        </g>

        {/* Static labels (counter-rotate to keep upright) */}
        {nodes.map(({ label, angle }) => {
          const rad = (angle * Math.PI) / 180;
          const x = 160 + (r + 28) * Math.sin(rad);
          const y = 160 - (r + 28) * Math.cos(rad);
          return (
            <text key={label} x={x} y={y} textAnchor="middle" dominantBaseline="middle"
              fontFamily="JetBrains Mono, monospace" fontSize="9" fill="rgba(58,58,56,0.5)"
              letterSpacing="1.5">
              {label}
            </text>
          );
        })}

        {/* Center node */}
        <circle cx="160" cy="160" r="38" fill="#F7F7F5" stroke="rgba(26,60,43,0.3)" strokeWidth="1.5" />
        <rect x="125" y="145" width="70" height="30" fill="#1A3C2B" />
        <text x="160" y="163" textAnchor="middle" dominantBaseline="middle"
          fontFamily="Space Grotesk, sans-serif" fontSize="9" fill="#F7F7F5" fontWeight="700" letterSpacing="1">
          DEBUGIFY AI
        </text>
      </svg>
    </div>
  );
};

/* ─── HERO SECTION ────────────────────────────────────────────────────────── */
const HeroSection = ({ onNavigate, user }) => {
  const heroCodeLines = [
    { content: <><span className="syn-keyword">function</span> <span className="syn-function">calculateTotal</span><span className="syn-operator">(</span><span className="syn-var">items</span><span className="syn-operator">) {'{'}</span></> },
    { content: <><span className="syn-keyword">  let</span> <span className="syn-var">total</span> <span className="syn-operator">=</span> <span className="syn-number">0</span><span className="syn-operator">;</span></> },
    { content: '' },
    { content: <><span className="syn-keyword">  for</span> <span className="syn-operator">(</span><span className="syn-keyword">let</span> <span className="syn-var">i</span> <span className="syn-operator">=</span> <span className="syn-number">0</span><span className="syn-operator">;</span> <span className="syn-var">i</span></>, highlight: 'error', marker: 'error', markerText: '⚠ BUG' },
    { content: <><span className="syn-keyword">    </span><span className="syn-var">total</span> <span className="syn-operator">+=</span> <span className="syn-var">items</span><span className="syn-operator">[</span><span className="syn-var">i</span><span className="syn-operator">].</span><span className="syn-var">price</span><span className="syn-operator">;</span></> },
    { content: <><span className="syn-operator">  {'}'}</span></> },
    { content: '' },
    { content: <><span className="syn-keyword">  return</span> <span className="syn-var">total</span><span className="syn-operator">;</span></> },
    { content: <><span className="syn-operator">{'}'}</span></> },
  ];

  return (
    <section className="min-h-screen flex items-center relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 w-full py-20 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">

        {/* Left: Typography */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <div className="mb-8">
            <StatusBadge color="green" text="AI CODE ANALYSIS SYSTEM ONLINE" />
          </div>

          <h1 className="font-grotesk font-bold text-grid leading-[0.9] mb-6" style={{ fontSize: 'clamp(52px, 7vw, 88px)', letterSpacing: '-0.04em' }}>
            Debug<br />
            <span className="text-forest">smarter.</span><br />
            Ship better<br />
            <span className="text-forest">code.</span>
          </h1>

          <p className="font-sans text-grid/55 leading-relaxed mb-10 max-w-lg" style={{ fontSize: 17 }}>
            Debugify uses AI to review your code, identify bugs, explain errors, and recommend improvements — before they reach production.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate(user ? 'review' : 'auth')}
              className="px-6 py-3 bg-forest text-paper font-mono text-xs tracking-widest hover:bg-forest-light transition-colors duration-150 flex items-center gap-2"
            >
              START FREE REVIEW <span>→</span>
            </button>
            <button
              onClick={() => onNavigate('features')}
              className="px-6 py-3 border border-grid/25 text-grid/60 font-mono text-xs tracking-widest hover:border-forest/50 hover:text-forest transition-all duration-150"
            >
              VIEW DEMO
            </button>
          </div>

          {/* Stats row */}
          <div className="mt-12 flex gap-8 pt-8 border-t border-grid/12">
            {[
              { val: '50K+', label: 'DEVELOPERS' },
              { val: '2M+',  label: 'BUGS CAUGHT' },
              { val: '99%',  label: 'ACCURACY' },
            ].map(({ val, label }) => (
              <div key={label}>
                <div className="font-grotesk font-bold text-2xl text-forest">{val}</div>
                <div className="font-mono text-2xs text-grid/35 tracking-widest mt-0.5">{label}</div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right: Code editor + review panel */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.15, ease: 'easeOut' }}
          className="space-y-3"
        >
          <CodeEditorPanel
            title="DEBUGIFY / CODE ANALYSIS"
            filename="main.js"
            lines={heroCodeLines}
            compact
          />
          <ReviewResultPanel />
        </motion.div>
      </div>
    </section>
  );
};

/* ─── LIVE CODE ANALYSIS SECTION ─────────────────────────────────────────── */
const LiveAnalysisSection = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const [activeFile, setActiveFile] = useState('App.js');

  const editorLines = [
    { content: <><span className="syn-keyword">import</span> <span className="syn-var">React</span><span className="syn-operator">,</span> <span className="syn-operator">{'{'}</span> <span className="syn-var">useState</span><span className="syn-operator">, </span><span className="syn-var">useEffect</span> <span className="syn-operator">{'}'}</span> <span className="syn-keyword">from</span> <span className="syn-string">'react'</span><span className="syn-operator">;</span></> },
    { content: '' },
    { content: <><span className="syn-keyword">const</span> <span className="syn-function">App</span> <span className="syn-operator">= () =&gt; {'{'}</span></> },
    { content: <><span className="syn-keyword">  const</span> <span className="syn-operator">[</span><span className="syn-var">data</span><span className="syn-operator">,</span> <span className="syn-var">setData</span><span className="syn-operator">] =</span> <span className="syn-function">useState</span><span className="syn-operator">(</span><span className="syn-keyword">null</span><span className="syn-operator">);</span></> },
    { content: '' },
    { content: <><span className="syn-function">  useEffect</span><span className="syn-operator">(() =&gt; {'{'}</span></> },
    { content: <><span className="syn-comment">    // Missing dependency array — infinite loop risk</span></> },
    { content: <><span className="syn-function">    fetch</span><span className="syn-operator">(</span><span className="syn-string">'/api/data'</span><span className="syn-operator">)</span></>, marker: 'warning', markerText: '⚠ WARN' },
    { content: <><span className="syn-operator">      .</span><span className="syn-function">then</span><span className="syn-operator">(r =&gt;</span> <span className="syn-var">r</span><span className="syn-operator">.</span><span className="syn-function">json</span><span className="syn-operator">())</span></> },
    { content: <><span className="syn-operator">      .</span><span className="syn-function">then</span><span className="syn-operator">(</span><span className="syn-var">setData</span><span className="syn-operator">);</span></> },
    { content: <><span className="syn-operator">  {'}'});</span></> },
    { content: '' },
    { content: <><span className="syn-keyword">  if</span> <span className="syn-operator">(!</span><span className="syn-var">data</span><span className="syn-operator">) </span><span className="syn-keyword">return</span> <span className="syn-keyword">null</span><span className="syn-operator">;</span></>, marker: 'error', markerText: '🔴 NULL' },
    { content: <><span className="syn-keyword">  return</span> <span className="syn-operator">&lt;</span><span className="syn-var">div</span><span className="syn-operator">&gt;{'{'}data.name{'}'}&lt;/</span><span className="syn-var">div</span><span className="syn-operator">&gt;;</span></> },
    { content: <><span className="syn-operator">{'}'}</span><span className="syn-operator">;</span></> },
  ];

  const issues = [
    { level: 'error',   color: '#FF8C69', label: 'BUG',         title: 'Potential null reference',          line: 'Line 24' },
    { level: 'warning', color: '#F4D35E', label: 'PERFORMANCE', title: 'Missing useEffect dependency array', line: 'Line 7' },
    { level: 'info',    color: '#9EFFBF', label: 'SUGGESTION',  title: "Consider using optional chaining",   line: 'Line 14' },
  ];

  return (
    <section ref={ref} className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6">
        <SectionLabel number="01" text="AI CODE REVIEW" />

        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.4 }}
          className="font-grotesk font-bold text-grid mb-10"
          style={{ fontSize: 'clamp(32px, 5vw, 54px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          Your AI debugging<br />workspace.
        </motion.h2>

        <div className="grid grid-cols-1 xl:grid-cols-[200px_1fr_280px] gap-0 border border-grid/20">
          {/* File tree sidebar */}
          <div className="border-r border-grid/15 bg-paper">
            <div className="px-4 py-3 border-b border-grid/12">
              <span className="font-mono text-2xs tracking-widest text-grid/40">PROJECT FILES</span>
            </div>
            <div className="p-3 space-y-0.5">
              {['▸ src', '  ├── App.js', '  ├── utils.js', '  └── api.js', '▸ tests', '  └── App.test.js'].map((f, i) => {
                const name = f.trim().replace(/[├└──▸]/g, '').trim();
                const isFile = f.includes('├') || f.includes('└');
                return (
                  <div
                    key={i}
                    onClick={() => isFile && setActiveFile(name)}
                    className={`font-mono text-[11px] px-2 py-1 tracking-wide cursor-pointer transition-colors duration-150 ${
                      activeFile === name ? 'bg-forest/8 text-forest' : 'text-grid/40 hover:text-grid/70'
                    }`}
                  >
                    {f}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Code editor */}
          <div className="bg-dark-editor overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between">
              <span className="font-mono text-2xs text-code-secondary">{activeFile}</span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xs text-gold">⚠ 2 WARNINGS</span>
                <span className="font-mono text-2xs text-coral">⬤ 1 ERROR</span>
              </div>
            </div>
            <div className="p-5 overflow-x-auto">
              {editorLines.map((line, i) => (
                <div key={i} className={`flex gap-4 items-start ${line.marker ? 'bg-white/[0.02] -mx-5 px-5' : ''}`}>
                  <span className="font-mono text-[11px] text-code-secondary/35 w-5 flex-shrink-0 text-right select-none mt-0.5">{i + 1}</span>
                  <div className="font-mono text-[13px] leading-7 flex-1 whitespace-nowrap">{line.content || <>&nbsp;</>}</div>
                  {line.marker && (
                    <span className={`font-mono text-[10px] flex-shrink-0 mt-1 px-1.5 py-0.5 ${
                      line.marker === 'error'   ? 'text-coral bg-coral/15' :
                      line.marker === 'warning' ? 'text-gold  bg-gold/15'  : 'text-mint  bg-mint/15'
                    }`}>{line.markerText}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* AI review panel */}
          <div className="border-l border-grid/15 bg-paper">
            <div className="px-4 py-3 border-b border-grid/12 flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-forest status-pulse" />
              <span className="font-mono text-2xs tracking-widest text-forest font-bold">DEBUGIFY AI</span>
            </div>
            <div className="divide-y divide-grid/10">
              {issues.map(({ level, color, label, title, line }) => (
                <div key={label} className="p-4 hover:bg-grid/[0.025] transition-colors duration-150 cursor-pointer group">
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="w-1.5 h-1.5 flex-shrink-0" style={{ background: color }} />
                    <span className="font-mono text-[10px] tracking-widest" style={{ color }}>{label}</span>
                  </div>
                  <p className="font-sans text-xs text-grid/65 leading-relaxed mb-1 group-hover:text-grid/80 transition-colors duration-150">{title}</p>
                  <span className="font-mono text-[10px] text-grid/30 tracking-widest">{line}</span>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-grid/12">
              <div className="font-mono text-2xs tracking-widest text-grid/30 mb-2">SCAN STATUS</div>
              <div className="h-0.5 bg-grid/10 overflow-hidden">
                <motion.div
                  className="h-full bg-forest"
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─── BENTO FEATURE GRID ──────────────────────────────────────────────────── */
const BentoGrid = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  const features = [
    {
      num: '01', title: 'BUG DETECTION', accent: '#FF8C69', accentName: 'coral',
      desc: 'Find hidden bugs before they become production problems.',
      visual: (
        <div className="space-y-1.5">
          {['const x = arr[arr.length];', 'null?.property.access()', 'for(i=0; i<=len; i++)'].map((line, i) => (
            <div key={i} className="flex items-center gap-3 bg-dark-editor px-3 py-1.5 border-l-2 border-coral">
              <span className="font-mono text-[10px] text-coral">⬤</span>
              <code className="font-mono text-[11px] text-code-primary/70">{line}</code>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: '02', title: 'AI CODE REVIEW', accent: '#1A3C2B', accentName: 'forest',
      desc: 'Get intelligent feedback on code quality, structure, and best practices.',
      visual: (
        <div className="space-y-2">
          {[
            { icon: '✓', text: 'Function complexity: Low',    color: '#9EFFBF' },
            { icon: '→', text: 'Consider early return pattern', color: '#F4D35E' },
            { icon: '✓', text: 'Error handling: Adequate',    color: '#9EFFBF' },
          ].map(({ icon, text, color }) => (
            <div key={text} className="flex items-start gap-2.5 bg-dark-editor px-3 py-2">
              <span className="font-mono text-xs mt-0.5" style={{ color }}>{icon}</span>
              <span className="font-mono text-[11px] text-code-primary/70">{text}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: '03', title: 'SECURITY ANALYSIS', accent: '#F4D35E', accentName: 'gold',
      desc: 'Identify risky patterns and potential security vulnerabilities.',
      visual: (
        <div className="bg-dark-editor p-3 border border-gold/20">
          <div className="font-mono text-2xs text-gold tracking-widest mb-2">SECURITY SCAN</div>
          {[
            { label: 'SQL Injection Risk',   sev: 'HIGH',   color: '#FF8C69' },
            { label: 'XSS Vulnerability',    sev: 'MEDIUM', color: '#F4D35E' },
            { label: 'Hardcoded Secrets',    sev: 'HIGH',   color: '#FF8C69' },
          ].map(({ label, sev, color }) => (
            <div key={label} className="flex justify-between items-center py-1 border-b border-white/5 last:border-0">
              <span className="font-mono text-[10px] text-code-primary/60">{label}</span>
              <span className="font-mono text-[9px] px-1.5 py-0.5" style={{ color, background: `${color}20` }}>{sev}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: '04', title: 'SMART REFACTORING', accent: '#9EFFBF', accentName: 'mint',
      desc: 'Transform complex code into cleaner, more maintainable solutions.',
      visual: (
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-dark-editor p-2.5 border-l-2 border-coral/60">
            <div className="font-mono text-[9px] text-coral/70 mb-1.5 tracking-widest">BEFORE</div>
            <code className="font-mono text-[10px] text-code-secondary leading-5 block">
              {'arr.filter(x =>'}<br/>{'  x !== null &&'}<br/>{'  x !== undefined)'}
            </code>
          </div>
          <div className="bg-dark-editor p-2.5 border-l-2 border-mint/60">
            <div className="font-mono text-[9px] text-mint/70 mb-1.5 tracking-widest">AFTER</div>
            <code className="font-mono text-[10px] text-mint/80 leading-5 block">
              {'arr.filter('}<br/>{'  Boolean'}<br/>{')'}
            </code>
          </div>
        </div>
      ),
    },
  ];

  return (
    <section ref={ref} className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border border-grid/20">
          {features.map(({ num, title, accent, desc, visual }, i) => (
            <motion.div
              key={num}
              initial={{ opacity: 0, y: 20 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: i * 0.08, duration: 0.4 }}
              className={`p-8 bg-paper hover:bg-grid/[0.02] transition-colors duration-200 group relative
                ${i === 0 || i === 2 ? 'border-r border-grid/15' : ''}
                ${i === 0 || i === 1 ? 'border-b border-grid/15' : ''}
              `}
            >
              {/* Accent bar */}
              <div className="h-0.5 w-8 mb-6 transition-all duration-200 group-hover:w-12" style={{ background: accent }} />

              <div className="flex items-start justify-between mb-3">
                <span className="font-mono text-2xs tracking-widest" style={{ color: accent }}>{num}.</span>
              </div>
              <h3 className="font-grotesk font-bold text-grid text-xl mb-3 tracking-tight" style={{ letterSpacing: '-0.02em' }}>{title}</h3>
              <p className="font-sans text-sm text-grid/50 leading-relaxed mb-6">{desc}</p>
              {visual}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── HOW IT WORKS ────────────────────────────────────────────────────────── */
const WorkflowSection = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  const steps = [
    { num: '01', title: 'SUBMIT CODE',  desc: 'Paste your code, upload a file, or connect your repository. Supports 12+ languages.' },
    { num: '02', title: 'AI ANALYSIS',  desc: 'Debugify analyzes your code for bugs, security risks, performance issues, and code quality.' },
    { num: '03', title: 'FIX & IMPROVE', desc: 'Understand each issue, apply one-click fixes, and ship cleaner, more reliable code.' },
  ];

  return (
    <section ref={ref} className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6">
        <SectionLabel number="02" text="WORKFLOW" />
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.4 }}
          className="font-grotesk font-bold text-grid mb-16"
          style={{ fontSize: 'clamp(32px, 5vw, 54px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          From code<br />to clarity.
        </motion.h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border border-grid/20">
          {steps.map(({ num, title, desc }, i) => (
            <motion.div
              key={num}
              initial={{ opacity: 0, y: 16 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: i * 0.1, duration: 0.4 }}
              className={`p-8 bg-paper relative ${i < 2 ? 'border-r border-grid/15' : ''}`}
            >
              {/* Connector arrow */}
              {i < 2 && (
                <div className="hidden md:block absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 z-10 bg-paper px-1">
                  <span className="font-mono text-xs text-grid/25">→</span>
                </div>
              )}
              <div className="font-grotesk font-bold text-5xl text-grid/8 mb-6 select-none">{num}</div>
              <div className="h-px bg-forest/30 w-8 mb-5" />
              <h3 className="font-mono text-sm tracking-widest text-forest mb-4">{title}</h3>
              <p className="font-sans text-sm text-grid/50 leading-relaxed">{desc}</p>

              {/* Step visual */}
              <div className={`mt-6 px-3 py-2 border font-mono text-xs ${
                i === 0 ? 'border-grid/15 text-grid/35' :
                i === 1 ? 'border-forest/20 text-forest/60' :
                          'border-mint/30 text-mint/70 bg-mint/5'
              }`}>
                {i === 0 && <span>$ paste code / upload file</span>}
                {i === 1 && <><span className="status-pulse inline-block w-1.5 h-1.5 bg-forest mr-2" />Scanning 847 lines...</>}
                {i === 2 && <><span>■ 3 bugs fixed</span> <span className="text-mint ml-2">CODE VERIFIED</span></>}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── METRICS ─────────────────────────────────────────────────────────────── */
const MetricsSection = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });

  const metrics = [
    { label: 'BUGS FOUND',     value: 24,   suffix: '',   color: '#FF8C69' },
    { label: 'CODE QUALITY',   value: 92,   suffix: '%',  color: '#1A3C2B' },
    { label: 'SECURITY SCORE', value: null, display: 'A+', color: '#F4D35E' },
    { label: 'PERFORMANCE',    value: null, display: 'OPTIMIZED', color: '#9EFFBF' },
  ];

  return (
    <section ref={ref} className="py-24 border-t border-grid/12 bg-forest">
      <div className="max-w-7xl mx-auto px-6">
        <h2
          className="font-grotesk font-bold text-paper mb-14"
          style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          Know what your code<br />is telling you.
        </h2>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border border-paper/10">
          {metrics.map(({ label, value, display, suffix, color }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 12 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: i * 0.08, duration: 0.4 }}
              className={`p-8 ${i < 3 ? 'border-r border-paper/10' : ''}`}
            >
              <div className="font-mono text-2xs tracking-widest mb-4" style={{ color: 'rgba(232,237,233,0.4)' }}>{label}</div>
              <div className="font-grotesk font-bold" style={{ fontSize: 'clamp(36px, 5vw, 60px)', color, letterSpacing: '-0.04em', lineHeight: 1 }}>
                {value !== null
                  ? inView ? <Counter target={value} suffix={suffix} /> : `0${suffix}`
                  : display
                }
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── LANGUAGES ───────────────────────────────────────────────────────────── */
const LanguagesSection = () => {
  const languages = ['JAVASCRIPT','TYPESCRIPT','PYTHON','JAVA','C++','C','REACT','NODE.JS','RUST','GO','RUBY','PHP'];
  return (
    <section className="py-16 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6">
        <div className="font-mono text-2xs tracking-widest text-grid/35 mb-6">SUPPORTED LANGUAGES</div>
        <div className="flex flex-wrap gap-2">
          {languages.map((lang) => (
            <button
              key={lang}
              className="px-4 py-2 border border-grid/20 font-mono text-xs tracking-widest text-grid/45 hover:bg-forest hover:text-paper hover:border-forest transition-all duration-150"
            >
              {lang}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── BEFORE / AFTER ──────────────────────────────────────────────────────── */
const BeforeAfterSection = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  const beforeLines = [
    { code: 'function getUser(id) {',         ok: true  },
    { code: "  const user = db.find(id);",    ok: true  },
    { code: "  return user.profile.name;",    ok: false },
    { code: '}',                               ok: true  },
    { code: '',                                ok: true  },
    { code: 'const items = fetchItems();',    ok: true  },
    { code: 'for(var i=0; i<=items.length; i++) {', ok: false },
    { code: '  process(items[i]);',            ok: false },
    { code: '}',                               ok: true  },
  ];

  const afterLines = [
    { code: 'function getUser(id) {',              ok: true },
    { code: '  const user = db.find(id);',         ok: true },
    { code: '  return user?.profile?.name ?? null;', ok: true, fixed: true },
    { code: '}',                                   ok: true },
    { code: '',                                    ok: true },
    { code: 'const items = await fetchItems();',   ok: true },
    { code: 'for(let i = 0; i < items.length; i++) {', ok: true, fixed: true },
    { code: '  process(items[i]);',                ok: true },
    { code: '}',                                   ok: true },
  ];

  return (
    <section ref={ref} className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.4 }}
          className="font-grotesk font-bold text-grid mb-10"
          style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          See the difference<br />AI review makes.
        </motion.h2>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-0 items-stretch">
          {/* Before */}
          <div className="border border-grid/20 overflow-hidden">
            <div className="px-4 py-2.5 bg-coral/8 border-b border-coral/20 flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-coral" />
              <span className="font-mono text-2xs tracking-widest text-coral">BEFORE</span>
            </div>
            <div className="bg-dark-editor p-4">
              {beforeLines.map((line, i) => (
                <div key={i} className={`flex gap-3 ${!line.ok ? 'bg-coral/8 -mx-4 px-4' : ''}`}>
                  <span className="font-mono text-[11px] text-code-secondary/30 w-4 select-none mt-0.5">{i+1}</span>
                  <code className={`font-mono text-[12px] leading-7 ${!line.ok ? 'text-coral/80' : 'text-code-primary/60'}`}>
                    {line.code || <>&nbsp;</>}
                  </code>
                </div>
              ))}
            </div>
          </div>

          {/* Divider */}
          <div className="flex items-center justify-center px-6 py-4">
            <div className="flex flex-col items-center gap-2">
              <div className="w-px h-8 bg-grid/20" />
              <div className="w-8 h-8 bg-forest flex items-center justify-center">
                <span className="font-mono text-xs text-paper">→</span>
              </div>
              <div className="font-mono text-[9px] text-grid/30 tracking-widest rotate-90 whitespace-nowrap">AI FIX</div>
              <div className="w-px h-8 bg-grid/20" />
            </div>
          </div>

          {/* After */}
          <div className="border border-grid/20 overflow-hidden">
            <div className="px-4 py-2.5 bg-mint/8 border-b border-mint/20 flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-mint" />
              <span className="font-mono text-2xs tracking-widest text-forest">DEBUGIFY FIXED</span>
            </div>
            <div className="bg-dark-editor p-4">
              {afterLines.map((line, i) => (
                <div key={i} className={`flex gap-3 ${line.fixed ? 'bg-mint/8 -mx-4 px-4' : ''}`}>
                  <span className="font-mono text-[11px] text-code-secondary/30 w-4 select-none mt-0.5">{i+1}</span>
                  <code className={`font-mono text-[12px] leading-7 ${line.fixed ? 'text-mint/90' : 'text-code-primary/60'}`}>
                    {line.code || <>&nbsp;</>}
                  </code>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─── AI NETWORK ──────────────────────────────────────────────────────────── */
const NetworkSection = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  return (
    <section ref={ref} className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-16 items-center">
        <div>
          <div className="font-mono text-2xs tracking-widest text-grid/35 mb-3">AI INTELLIGENCE</div>
          <h2 className="font-grotesk font-bold text-grid mb-6"
            style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}>
            Every angle.<br />Every issue.
          </h2>
          <p className="font-sans text-grid/50 leading-relaxed mb-8" style={{ maxWidth: 440 }}>
            Debugify's AI engine simultaneously analyzes your code across multiple dimensions — catching bugs, security vulnerabilities, and performance issues in a single pass.
          </p>
          <div className="space-y-3">
            {['Bug Detection','Security Scanning','Performance Analysis','Code Quality','Test Coverage'].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <div className="w-1.5 h-1.5 bg-forest status-pulse" />
                <span className="font-mono text-xs tracking-widest text-grid/55">{item}</span>
              </div>
            ))}
          </div>
        </div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={inView ? { opacity: 1 } : {}}
          transition={{ duration: 0.6 }}
          className="border border-grid/15 bg-paper/60"
        >
          <AINetworkGraph />
        </motion.div>
      </div>
    </section>
  );
};

/* ─── TEST RESULTS ────────────────────────────────────────────────────────── */
const TestingSection = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  const tests = [
    { name: 'Authentication Tests',  status: 'PASSED', ok: true  },
    { name: 'API Validation Tests',  status: 'PASSED', ok: true  },
    { name: 'Code Review Engine',    status: 'PASSED', ok: true  },
    { name: 'Edge Case Analysis',    status: 'FAILED', ok: false },
    { name: 'Database Connection',   status: 'PASSED', ok: true  },
  ];
  const passed = tests.filter(t => t.ok).length;
  const total  = tests.length;

  return (
    <section ref={ref} className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6">
        <SectionLabel number="03" text="TESTING" />
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.4 }}
          className="font-grotesk font-bold text-grid mb-10"
          style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          Test with<br />confidence.
        </motion.h2>

        <div className="max-w-2xl border border-grid/20 bg-paper">
          <div className="px-5 py-3.5 border-b border-grid/12 flex items-center justify-between">
            <span className="font-mono text-2xs tracking-widest text-grid/50">TEST SUITE RESULTS</span>
            <div className="flex items-center gap-4">
              <span className="font-mono text-2xs text-forest tracking-widest">{passed} PASSED</span>
              <span className="font-mono text-2xs text-coral tracking-widest">{total - passed} FAILED</span>
            </div>
          </div>

          <div className="divide-y divide-grid/8">
            {tests.map(({ name, status, ok }, i) => (
              <motion.div
                key={name}
                initial={{ opacity: 0, x: -8 }}
                animate={inView ? { opacity: 1, x: 0 } : {}}
                transition={{ delay: 0.1 + i * 0.07, duration: 0.3 }}
                className="px-5 py-3.5 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className={`font-mono text-sm ${ok ? 'text-mint' : 'text-coral'}`}>
                    {ok ? '✓' : '✕'}
                  </span>
                  <span className="font-sans text-sm text-grid/65">{name}</span>
                </div>
                <span className={`font-mono text-[10px] tracking-widest px-2 py-1 ${
                  ok ? 'text-forest bg-forest/8 border border-forest/15' : 'text-coral bg-coral/8 border border-coral/15'
                }`}>{status}</span>
              </motion.div>
            ))}
          </div>

          {/* Progress bar */}
          <div className="px-5 py-4 border-t border-grid/12">
            <div className="flex justify-between mb-2">
              <span className="font-mono text-2xs text-grid/35 tracking-widest">PASS RATE</span>
              <span className="font-mono text-2xs text-forest tracking-widest">{Math.round((passed/total)*100)}%</span>
            </div>
            <div className="h-0.5 bg-grid/10">
              <motion.div
                className="h-full bg-forest"
                initial={{ width: 0 }}
                animate={inView ? { width: `${(passed/total)*100}%` } : {}}
                transition={{ duration: 0.8, delay: 0.5, ease: 'easeOut' }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─── CTA SECTION ─────────────────────────────────────────────────────────── */
const CTASection = ({ onNavigate, user }) => (
  <section className="py-24 border-t border-grid/12 bg-forest relative overflow-hidden">
    {/* Decorative grid overlay */}
    <div className="absolute inset-0 opacity-5" style={{
      backgroundImage: 'linear-gradient(rgba(247,247,245,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(247,247,245,0.3) 1px, transparent 1px)',
      backgroundSize: '60px 60px',
    }} />
    <div className="max-w-7xl mx-auto px-6 text-center relative z-10">
      <div className="font-mono text-2xs tracking-widest text-mint/60 mb-6">
        <span className="status-pulse inline-block w-1.5 h-1.5 bg-mint mr-2" />
        SYSTEM READY
      </div>
      <h2 className="font-grotesk font-bold text-paper mb-6"
        style={{ fontSize: 'clamp(36px, 6vw, 72px)', letterSpacing: '-0.04em', lineHeight: 0.9 }}>
        Ready to debug<br />differently?
      </h2>
      <p className="font-sans text-paper/50 max-w-lg mx-auto mb-10 leading-relaxed">
        Stop guessing where the problem is. Let Debugify analyze your code and help you build better software.
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        <button
          onClick={() => onNavigate(user ? 'review' : 'auth')}
          className="px-8 py-3.5 bg-mint text-forest font-mono text-xs tracking-widest hover:bg-[#7EE8A0] transition-colors duration-150 flex items-center gap-2"
        >
          START DEBUGGING FOR FREE <span>→</span>
        </button>
        <button
          onClick={() => onNavigate('features')}
          className="px-8 py-3.5 border border-paper/25 text-paper/70 font-mono text-xs tracking-widest hover:border-paper/50 hover:text-paper transition-all duration-150"
        >
          EXPLORE THE PLATFORM
        </button>
      </div>
    </div>
  </section>
);

/* ─── CONTACT FORM ────────────────────────────────────────────────────────── */
const ContactForm = () => {
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', type: '', message: '' });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (form.name && form.email && form.message) setSubmitted(true);
  };

  return (
    <section className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6 flex justify-center">
        <div className="relative w-full max-w-2xl">
          {/* L-corner markers */}
          {['tl','tr','bl','br'].map(pos => (
            <div key={pos} className={`corner-marker ${pos}`} style={{ width: 16, height: 16, opacity: 0.3 }} />
          ))}

          <div className="border border-grid/20 p-10 bg-paper">
            <div className="font-mono text-2xs tracking-widest text-grid/35 mb-2">CONTACT</div>
            <h2 className="font-grotesk font-bold text-grid mb-8"
              style={{ fontSize: 'clamp(24px, 3vw, 36px)', letterSpacing: '-0.03em' }}>
              Get in touch.
            </h2>

            {submitted ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="py-12 text-center"
              >
                <div className="w-8 h-8 bg-forest flex items-center justify-center mx-auto mb-4">
                  <span className="text-paper font-mono text-sm">✓</span>
                </div>
                <p className="font-grotesk font-bold text-forest text-xl mb-2">Message sent.</p>
                <p className="font-mono text-xs text-grid/40 tracking-widest">WE'LL BE IN TOUCH SHORTLY</p>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {[
                  { key: 'name',    label: 'NAME',         type: 'text',  placeholder: 'John Doe' },
                  { key: 'email',   label: 'EMAIL',        type: 'email', placeholder: 'you@company.com' },
                  { key: 'type',    label: 'PROJECT TYPE', type: 'text',  placeholder: 'e.g. Web App, API, Library' },
                ].map(({ key, label, type, placeholder }) => (
                  <div key={key}>
                    <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5">{label}</label>
                    <input
                      type={type}
                      value={form[key]}
                      onChange={e => setForm({ ...form, [key]: e.target.value })}
                      placeholder={placeholder}
                      className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/40 transition-colors duration-150"
                      style={{ borderRadius: 0 }}
                    />
                  </div>
                ))}
                <div>
                  <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5">MESSAGE</label>
                  <textarea
                    rows={4}
                    value={form.message}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    placeholder="Tell us about your project..."
                    className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/40 transition-colors duration-150 resize-none"
                    style={{ borderRadius: 0 }}
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 bg-forest text-paper font-mono text-xs tracking-widest hover:bg-forest-light transition-colors duration-150"
                >
                  SEND MESSAGE →
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─── FOOTER ──────────────────────────────────────────────────────────────── */
const Footer = ({ onNavigate }) => (
  <footer className="border-t border-grid/15 bg-paper">
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-10">
        {/* Brand */}
        <div>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-7 h-7 bg-forest flex items-center justify-center">
              <span className="font-mono text-paper text-[10px] font-bold">&lt;/&gt;</span>
            </div>
            <span className="font-grotesk font-bold text-forest text-base tracking-tight">DEBUGIFY</span>
          </div>
          <p className="font-mono text-2xs text-grid/35 tracking-widest leading-5 max-w-44">
            AI-POWERED CODE REVIEW PLATFORM
          </p>
        </div>

        {/* Links */}
        {[
          { heading: 'PRODUCT',  links: [['FEATURES','features'],['DOCS','docs'],['BLOG','blog'],['PRICING','auth']] },
          { heading: 'COMPANY',  links: [['ABOUT','landing'],['BLOG','blog'],['CAREERS','landing'],['CONTACT','landing']] },
          { heading: 'CONNECT',  links: [['GITHUB','landing'],['LINKEDIN','landing'],['CONTACT','landing']] },
        ].map(({ heading, links }) => (
          <div key={heading}>
            <div className="font-mono text-2xs tracking-widest text-grid/35 mb-4">{heading}</div>
            <div className="space-y-2.5">
              {links.map(([label, page]) => (
                <button
                  key={label}
                  onClick={() => onNavigate(page)}
                  className="block font-mono text-2xs tracking-widest text-grid/45 hover:text-forest transition-colors duration-150"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-grid/12 pt-6 flex flex-col md:flex-row justify-between items-center gap-3">
        <span className="font-mono text-2xs tracking-widest text-grid/30">© 2026 DEBUGIFY</span>
        <span className="font-mono text-2xs tracking-widest text-grid/25">BUILT FOR DEVELOPERS</span>
      </div>
    </div>
  </footer>
);

/* ─── MAIN LANDING PAGE ───────────────────────────────────────────────────── */
export default function LandingPage({ onGetStarted, onLogin, onHowItWorks, user, onNavigate }) {
  const nav = onNavigate || onGetStarted;

  const handleNavigate = (page) => {
    if (page === 'review' || page === 'auth') {
      onGetStarted?.();
    } else if (onNavigate) {
      onNavigate(page);
    }
  };

  return (
    <div className="text-grid">
      <HeroSection    onNavigate={handleNavigate} user={user} />
      <LiveAnalysisSection />
      <BentoGrid />
      <WorkflowSection />
      <MetricsSection />
      <LanguagesSection />
      <BeforeAfterSection />
      <NetworkSection />
      <TestingSection />
      <CTASection     onNavigate={handleNavigate} user={user} />
      <ContactForm />
      <Footer         onNavigate={handleNavigate} />
    </div>
  );
}

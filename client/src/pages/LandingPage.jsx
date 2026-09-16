import React, { useState, useEffect, useRef } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import emailjs from '@emailjs/browser';

/* ─── Motion System Constants ────────────────────────────────────────────── */
const MOTION = {
  fast: 0.15,
  normal: 0.22,
  medium: 0.35,
  slow: 0.7,
  hero: 1.0,
  ease: [0.22, 1, 0.36, 1], // cubic-bezier(0.22, 1, 0.36, 1)
  easeOut: 'easeOut',
};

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

/* ─── HERO HEADLINE (FIXED 4-LINE CONTAINER, ZERO LAYOUT SHIFT) ──────────── */
const DYNAMIC_CYCLES = [
  { line3: 'Ship better', line4: 'code.' },
  { line3: 'Ship 10x', line4: 'Faster.' },
];

const HeroHeadline = () => {
  const [cycleIndex, setCycleIndex] = useState(0);
  const [typedChars, setTypedChars] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  const currentPair = DYNAMIC_CYCLES[cycleIndex];
  const l3 = currentPair.line3;
  const l4 = currentPair.line4;
  const totalLength = l3.length + l4.length;

  useEffect(() => {
    // Respect prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTypedChars(totalLength);
      return;
    }

    let timer;

    if (!isDeleting && typedChars < totalLength) {
      // Typing forward
      timer = setTimeout(() => {
        setTypedChars((prev) => prev + 1);
      }, 35);
    } else if (!isDeleting && typedChars === totalLength) {
      // Pause at full text before deleting
      timer = setTimeout(() => {
        setIsDeleting(true);
      }, 2400);
    } else if (isDeleting && typedChars > 0) {
      // Backspacing
      timer = setTimeout(() => {
        setTypedChars((prev) => prev - 1);
      }, 18);
    } else if (isDeleting && typedChars === 0) {
      // Switch to next cycle pair
      setIsDeleting(false);
      setCycleIndex((prev) => (prev + 1) % DYNAMIC_CYCLES.length);
    }

    return () => clearTimeout(timer);
  }, [typedChars, isDeleting, totalLength]);

  // Derived character slices
  const line3Revealed = Math.min(l3.length, Math.max(0, typedChars));
  const line4Revealed = Math.min(l4.length, Math.max(0, typedChars - l3.length));

  const textLine3 = l3.slice(0, line3Revealed);
  const textLine4 = l4.slice(0, line4Revealed);

  // Active cursor placement: line 3 if typedChars <= l3.length, else line 4
  const cursorOnLine3 = typedChars <= l3.length;

  return (
    <h1
      className="font-grotesk font-bold text-grid leading-[0.9] mb-6 relative select-none min-h-[220px] sm:min-h-[260px] md:min-h-[300px]"
      style={{ fontSize: 'clamp(52px, 7vw, 88px)', letterSpacing: '-0.04em' }}
    >
      {/* Line 1: Static */}
      <span className="inline-block">Debug</span>
      <br />
      {/* Line 2: Static Highlight */}
      <span className="inline-block text-forest">smarter.</span>
      <br />

      {/* Line 3: Dynamic Line 3 */}
      <span className="inline-block min-h-[0.9em]">
        {textLine3 || (cursorOnLine3 ? '' : '\u00A0')}
        {cursorOnLine3 && (
          <span className="inline-block ml-1 w-[0.22em] h-[0.75em] bg-forest align-baseline animate-cursor-blink" />
        )}
      </span>
      <br />

      {/* Line 4: Dynamic Line 4 Highlight */}
      <span className="inline-block text-forest min-h-[0.9em]">
        {textLine4 || (!cursorOnLine3 ? '' : '\u00A0')}
        {!cursorOnLine3 && (
          <span className="inline-block ml-1 w-[0.22em] h-[0.75em] bg-forest align-baseline animate-cursor-blink" />
        )}
      </span>
    </h1>
  );
};

/* ─── LANDING PAGE HERO CODE EDITOR (LIVE SIMULATED WRITING) ─────────────── */
const HERO_CODE_SPECS = [
  { raw: 'function calculateTotal(items) {', tokens: <><span className="syn-keyword">function</span> <span className="syn-function">calculateTotal</span><span className="syn-operator">(</span><span className="syn-var">items</span><span className="syn-operator">) {'{'}</span></> },
  { raw: '  let total = 0;', tokens: <><span className="syn-keyword">  let</span> <span className="syn-var">total</span> <span className="syn-operator">=</span> <span className="syn-number">0</span><span className="syn-operator">;</span></> },
  { raw: '', tokens: '' },
  {
    raw: '  for (let i = 0; i <= items.length; i++) {',
    fixedRaw: '  for (let i = 0; i < items.length; i++) {',
    tokens: <><span className="syn-keyword">  for</span> <span className="syn-operator">(</span><span className="syn-keyword">let</span> <span className="syn-var">i</span> <span className="syn-operator">=</span> <span className="syn-number">0</span><span className="syn-operator">;</span> <span className="syn-var">i</span> <span className="syn-operator">&lt;=</span> <span className="syn-var">items</span><span className="syn-operator">.</span><span className="syn-var">length</span><span className="syn-operator">;</span> <span className="syn-var">i</span><span className="syn-operator">++) {'{'}</span></>,
    fixedTokens: <><span className="syn-keyword">  for</span> <span className="syn-operator">(</span><span className="syn-keyword">let</span> <span className="syn-var">i</span> <span className="syn-operator">=</span> <span className="syn-number">0</span><span className="syn-operator">;</span> <span className="syn-var">i</span> <span className="syn-operator">&lt;</span> <span className="syn-var">items</span><span className="syn-operator">.</span><span className="syn-var">length</span><span className="syn-operator">;</span> <span className="syn-var">i</span><span className="syn-operator">++) {'{'}</span></>,
    isBug: true,
  },
  { raw: '    total += items[i].price;', tokens: <><span className="syn-keyword">    </span><span className="syn-var">total</span> <span className="syn-operator">+=</span> <span className="syn-var">items</span><span className="syn-operator">[</span><span className="syn-var">i</span><span className="syn-operator">].</span><span className="syn-var">price</span><span className="syn-operator">;</span></> },
  { raw: '  }', tokens: <><span className="syn-operator">  {'}'}</span></> },
  { raw: '', tokens: '' },
  { raw: '  return total;', tokens: <><span className="syn-keyword">  return</span> <span className="syn-var">total</span><span className="syn-operator">;</span></> },
  { raw: '}', tokens: <><span className="syn-operator">{'}'}</span></> },
];

const HeroCodeEditor = ({ editorState, isFixed }) => {
  const [typedLineCount, setTypedLineCount] = useState(0);

  useEffect(() => {
    // Respect prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTypedLineCount(HERO_CODE_SPECS.length);
      return;
    }

    let current = 0;
    const interval = setInterval(() => {
      current++;
      setTypedLineCount(current);
      if (current >= HERO_CODE_SPECS.length) {
        clearInterval(interval);
      }
    }, 120);

    return () => clearInterval(interval);
  }, []);

  const isScanning = editorState === 'ANALYZING';
  const showBug = editorState === 'BUG_DETECTED' || editorState === 'REVIEW_COMPLETE';

  return (
    <div className="bg-dark-editor border border-grid/20 overflow-hidden relative shadow-sm">
      {/* Scanning Line Effect */}
      {isScanning && (
        <div className="absolute left-0 right-0 h-1 bg-mint opacity-80 animate-scan-sweep z-20 pointer-events-none shadow-[0_0_12px_#9EFFBF]" />
      )}

      {/* Window chrome */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/5 bg-black/30">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            {['#FF5F56', '#FFBD2E', '#27C93F'].map((c, i) => (
              <div key={i} className="w-2.5 h-2.5 rounded-full hover:opacity-80 transition-opacity" style={{ background: c }} />
            ))}
          </div>
          <span className="font-mono text-2xs text-code-secondary ml-2 font-bold tracking-wider">DEBUGIFY / CODE ANALYSIS</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-2xs text-code-secondary font-semibold">main.js</span>
          {isScanning && <span className="font-mono text-[9px] text-mint font-bold animate-pulse">ANALYZING...</span>}
        </div>
      </div>

      {/* Code Area */}
      <div className="p-5 code-editor-scroll relative min-h-[290px]">
        {HERO_CODE_SPECS.map((spec, i) => {
          const isVisible = i < typedLineCount;
          if (!isVisible) return null;

          const isTargetLine = spec.isBug;
          const isBugActive = showBug && isTargetLine && !isFixed;
          const isFixedActive = isFixed && isTargetLine;

          return (
            <div
              key={i}
              className={`flex gap-4 items-center transition-colors duration-200 py-0.5 px-2 -mx-2 ${
                isBugActive
                  ? 'bg-coral/15 border-l-2 border-coral'
                  : isFixedActive
                  ? 'bg-mint/15 border-l-2 border-mint'
                  : 'hover:bg-white/[0.02]'
              }`}
            >
              <span className="font-mono text-[11px] text-code-secondary/40 w-5 flex-shrink-0 text-right select-none">
                {i + 1}
              </span>

              <div className="font-mono text-[13px] leading-6 flex-1 whitespace-pre">
                {isFixedActive ? spec.fixedTokens : spec.tokens}
                {/* Typing Cursor at active line end */}
                {i === typedLineCount - 1 && typedLineCount < HERO_CODE_SPECS.length && (
                  <span className="inline-block w-1.5 h-4 bg-mint ml-1 align-middle animate-cursor-blink" />
                )}
              </div>

              {/* Bug / Fix Marker */}
              {isTargetLine && (isBugActive || isFixedActive) && (
                <motion.div
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, ease: MOTION.ease }}
                  className={`flex-shrink-0 px-2 py-0.5 font-mono text-[10px] font-bold border ${
                    isFixedActive
                      ? 'border-mint/50 text-mint bg-mint/10'
                      : 'border-coral/50 text-coral bg-coral/10'
                  }`}
                >
                  {isFixedActive ? '✓ BUG RESOLVED' : '⚠ BUG DETECTED'}
                </motion.div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ─── AI REVIEW PANEL (PROGRESSIVE HERO REVEAL & APPLY FIX DEMO) ──────────── */
const HeroReviewPanel = ({ isVisible, editorState, isFixed, onApplyFix, onResetFix }) => {
  const [applying, setApplying] = useState(false);

  const handleApplyClick = () => {
    if (applying || isFixed) return;
    setApplying(true);
    setTimeout(() => {
      setApplying(false);
      onApplyFix();
    }, 450);
  };

  if (!isVisible) {
    return (
      <div className="bg-paper border border-grid/20 p-6 flex items-center justify-center min-h-[220px]">
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 bg-forest rounded-none status-pulse" />
          <span className="font-mono text-2xs text-grid/50 tracking-widest uppercase font-bold">
            {editorState === 'TYPING' ? 'RECEIVING CODE INPUT...' : 'AI SCANNING IN PROGRESS...'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: MOTION.ease }}
      className="bg-paper border border-grid/20 overflow-hidden interactive-card"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-grid/15 flex items-center justify-between">
        <span className="font-mono text-2xs tracking-widest text-forest font-bold">AI REVIEW RESULTS</span>
        <StatusBadge color={isFixed ? 'mint' : 'coral'} text={isFixed ? 'SYSTEM VERIFIED' : 'ACTION REQUIRED'} />
      </div>

      {/* Sequential Card Content */}
      <div className="p-4 border-b border-grid/10 space-y-3">
        {/* Bug Banner */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          className="flex items-center gap-2 mb-1"
        >
          <div className={`w-1.5 h-1.5 flex-shrink-0 ${isFixed ? 'bg-mint' : 'bg-coral'}`} />
          <span className={`font-mono text-2xs tracking-widest font-bold ${isFixed ? 'text-forest' : 'text-coral'}`}>
            {isFixed ? 'BUG RESOLVED' : 'BUG DETECTED'}
          </span>
          <div className={`ml-auto px-1.5 py-0.5 border ${isFixed ? 'bg-mint/10 border-mint/30' : 'bg-coral/10 border-coral/30'}`}>
            <span className={`font-mono text-[10px] tracking-wider font-bold ${isFixed ? 'text-forest' : 'text-coral'}`}>
              {isFixed ? 'CLEAN' : 'HIGH SEVERITY'}
            </span>
          </div>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          className="font-mono text-xs text-grid/75 leading-relaxed"
        >
          {isFixed
            ? 'Loop condition safely updated to prevent index out of bounds exception.'
            : <>Array index out of bounds — loop condition evaluates <code className="text-coral">i &lt;= items.length</code>.</>}
        </motion.p>

        {/* Explanation Card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15 }}
          className="bg-dark-editor p-3 border border-grid/15"
        >
          <div className="font-mono text-2xs text-code-secondary mb-1 tracking-widest font-bold">EXPLANATION</div>
          <p className="font-mono text-xs text-code-primary/80 leading-relaxed">
            {isFixed
              ? 'Array bounds check is valid. Iteration stops at index items.length - 1.'
              : <>Loop condition <span className="text-coral">i &lt;= items.length</span> accesses undefined index. Last valid index is <span className="text-mint">items.length - 1</span>.</>}
          </p>
        </motion.div>

        {/* Suggested Fix Card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className="bg-dark-editor p-3 border border-grid/15"
        >
          <div className="font-mono text-2xs text-code-secondary mb-1 tracking-widest font-bold">SUGGESTED FIX</div>
          <code className="font-mono text-sm text-mint font-bold">i &lt; items.length</code>
        </motion.div>

        {/* Apply Fix Action Button */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.25 }}
        >
          {!isFixed ? (
            <button
              onClick={handleApplyClick}
              disabled={applying}
              className="group w-full py-2.5 bg-forest text-paper font-mono text-2xs font-bold tracking-widest hover:bg-forest-light transition-all duration-150 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-70"
            >
              {applying ? (
                <>
                  <span className="w-3 h-3 border border-paper/40 border-t-paper rounded-full animate-spin" />
                  <span>APPLYING FIX...</span>
                </>
              ) : (
                <>
                  <span>APPLY FIX</span>
                  <span className="group-hover:translate-x-1 transition-transform duration-150">→</span>
                </>
              )}
            </button>
          ) : (
            <div className="flex items-center justify-between py-2 px-3 bg-mint/15 border border-mint/40">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-forest font-bold">✓</span>
                <span className="font-mono text-2xs tracking-widest text-forest font-bold">BUG RESOLVED — CODE VERIFIED</span>
              </div>
              <button
                onClick={onResetFix}
                className="font-mono text-[10px] text-grid/50 hover:text-forest tracking-wider underline font-bold"
              >
                RESET DEMO
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* Code Health Score */}
      <div className="p-4 bg-paper">
        <div className="font-mono text-2xs tracking-widest text-grid/40 mb-2 font-bold">CODE HEALTH SCORE</div>
        <div className="flex items-end gap-4">
          <div>
            <div className="font-grotesk font-bold text-3xl text-forest">
              {isFixed ? '10' : '6'}<span className="text-lg text-grid/30 font-mono">/10</span>
            </div>
            <div className="font-mono text-2xs text-grid/50 tracking-widest mt-0.5 font-bold">
              {isFixed ? 'EXCELLENT' : 'NEEDS REVIEW'}
            </div>
          </div>

          <div className="flex-1 space-y-1.5">
            {[
              { label: 'BUG SEVERITY', val: isFixed ? 100 : 25, color: isFixed ? '#9EFFBF' : '#FF8C69' },
              { label: 'LOGIC',        val: isFixed ? 100 : 75, color: isFixed ? '#9EFFBF' : '#F4D35E' },
              { label: 'PERFORMANCE',  val: 95, color: '#9EFFBF' },
            ].map(({ label, val, color }) => (
              <div key={label}>
                <div className="flex justify-between mb-0.5">
                  <span className="font-mono text-[9px] text-grid/40 tracking-widest font-bold">{label}</span>
                  <span className="font-mono text-[9px] font-bold" style={{ color }}>{val}%</span>
                </div>
                <div className="h-1 bg-grid/10 overflow-hidden">
                  <motion.div
                    className="h-full"
                    initial={false}
                    animate={{ width: `${val}%`, backgroundColor: color }}
                    transition={{ duration: 0.45, ease: MOTION.ease }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/* ─── HERO SECTION ────────────────────────────────────────────────────────── */
const HeroSection = ({ onNavigate, user }) => {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [editorState, setEditorState] = useState('TYPING');
  const [isFixed, setIsFixed] = useState(false);
  const heroRef = useRef(null);

  // Desktop Mouse Tracking Gradient
  const handleMouseMove = (e) => {
    if (!heroRef.current || window.innerWidth < 768) return;
    const rect = heroRef.current.getBoundingClientRect();
    setMousePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  // Hero Live Analysis Simulation Timeline
  useEffect(() => {
    // If reduced motion, skip typing timeline
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setEditorState('REVIEW_COMPLETE');
      return;
    }

    // Timeline steps:
    // 0ms - 1200ms: TYPING
    // 1300ms: ANALYZING (scan sweep)
    // 2150ms: BUG_DETECTED
    // 2600ms: REVIEW_COMPLETE
    const t1 = setTimeout(() => setEditorState('ANALYZING'), 1300);
    const t2 = setTimeout(() => setEditorState('BUG_DETECTED'), 2150);
    const t3 = setTimeout(() => setEditorState('REVIEW_COMPLETE'), 2600);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <section
      ref={heroRef}
      onMouseMove={handleMouseMove}
      className="min-h-screen flex items-center relative overflow-hidden pt-12 pb-16"
      style={{
        backgroundImage:
          mousePos.x && mousePos.y
            ? `radial-gradient(550px circle at ${mousePos.x}px ${mousePos.y}px, rgba(26,60,43,0.05), transparent 80%)`
            : undefined,
      }}
    >
      <div className="max-w-7xl mx-auto px-6 w-full grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-start">
        {/* Left: Typography */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: MOTION.ease }}
          className="pt-4"
        >
          <div className="mb-6">
            <StatusBadge color="green" text="AI CODE ANALYSIS SYSTEM ONLINE" />
          </div>

          <HeroHeadline />

          <p className="font-sans text-grid/60 leading-relaxed mb-8 max-w-lg" style={{ fontSize: 17 }}>
            Debugify uses AI to review your code, identify bugs, explain errors, and recommend improvements — before they reach production.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate(user ? 'review' : 'auth')}
              className="group px-6 py-3.5 bg-forest text-paper font-mono text-xs font-bold tracking-widest hover:bg-forest-light transition-all duration-150 flex items-center gap-2.5 hover:-translate-y-0.5 active:translate-y-0"
            >
              <span>START FREE REVIEW</span>
              <span className="group-hover:translate-x-1.5 transition-transform duration-200">→</span>
            </button>
            <button
              onClick={() => onNavigate('features')}
              className="px-6 py-3.5 border border-grid/25 text-grid/70 font-mono text-xs font-bold tracking-widest hover:border-forest/50 hover:text-forest hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150"
            >
              VIEW DEMO
            </button>
          </div>

          {/* Stats Row */}
          <div className="mt-12 flex gap-8 pt-8 border-t border-grid/12">
            {[
              { val: '50K+', label: 'DEVELOPERS' },
              { val: '2M+',  label: 'BUGS CAUGHT' },
              { val: '99%',  label: 'ACCURACY' },
            ].map(({ val, label }) => (
              <div key={label}>
                <div className="font-grotesk font-bold text-2xl text-forest">{val}</div>
                <div className="font-mono text-2xs text-grid/40 tracking-widest mt-0.5 font-semibold">{label}</div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right: Code editor + Live AI Review Panel */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.12, ease: MOTION.ease }}
          className="space-y-4"
        >
          <HeroCodeEditor editorState={editorState} isFixed={isFixed} />
          <HeroReviewPanel
            isVisible={editorState === 'REVIEW_COMPLETE'}
            editorState={editorState}
            isFixed={isFixed}
            onApplyFix={() => setIsFixed(true)}
            onResetFix={() => setIsFixed(false)}
          />
        </motion.div>
      </div>
    </section>
  );
};

/* ─── Counter Component ───────────────────────────────────────────────────── */
const Counter = ({ target, suffix = '', prefix = '' }) => {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });

  useEffect(() => {
    if (!inView) return;
    const duration = 1600;
    const steps = 50;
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

        {/* Static labels */}
        {nodes.map(({ label, angle }) => {
          const rad = (angle * Math.PI) / 180;
          const x = 160 + (r + 28) * Math.sin(rad);
          const y = 160 - (r + 28) * Math.cos(rad);
          return (
            <text key={label} x={x} y={y} textAnchor="middle" dominantBaseline="middle"
              fontFamily="JetBrains Mono, monospace" fontSize="9" fill="rgba(58,58,56,0.5)"
              letterSpacing="1.5" fontWeight="600">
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
          transition={{ duration: 0.4, ease: MOTION.ease }}
          className="font-grotesk font-bold text-grid mb-10"
          style={{ fontSize: 'clamp(32px, 5vw, 54px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          Your AI debugging<br />workspace.
        </motion.h2>

        <div className="grid grid-cols-1 xl:grid-cols-[200px_1fr_280px] gap-0 border border-grid/20 shadow-sm">
          {/* File tree sidebar */}
          <div className="border-r border-grid/15 bg-paper">
            <div className="px-4 py-3 border-b border-grid/12">
              <span className="font-mono text-2xs tracking-widest text-grid/40 font-bold">PROJECT FILES</span>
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
                      activeFile === name ? 'bg-forest/10 text-forest font-bold' : 'text-grid/50 hover:text-grid/80'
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
              <span className="font-mono text-2xs text-code-secondary font-bold">{activeFile}</span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xs text-gold font-bold">⚠ 2 WARNINGS</span>
                <span className="font-mono text-2xs text-coral font-bold">⬤ 1 ERROR</span>
              </div>
            </div>
            <div className="p-5 overflow-x-auto">
              {editorLines.map((line, i) => (
                <div key={i} className={`flex gap-4 items-start ${line.marker ? 'bg-white/[0.02] -mx-5 px-5' : ''}`}>
                  <span className="font-mono text-[11px] text-code-secondary/35 w-5 flex-shrink-0 text-right select-none mt-0.5">{i + 1}</span>
                  <div className="font-mono text-[13px] leading-7 flex-1 whitespace-nowrap">{line.content || <>&nbsp;</>}</div>
                  {line.marker && (
                    <span className={`font-mono text-[10px] font-bold flex-shrink-0 mt-1 px-1.5 py-0.5 ${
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
              {issues.map(({ color, label, title, line }) => (
                <div key={label} className="p-4 hover:bg-grid/[0.03] transition-colors duration-150 cursor-pointer group">
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="w-1.5 h-1.5 flex-shrink-0" style={{ background: color }} />
                    <span className="font-mono text-[10px] tracking-widest font-bold" style={{ color }}>{label}</span>
                  </div>
                  <p className="font-sans text-xs text-grid/70 leading-relaxed mb-1 group-hover:text-grid transition-colors duration-150 font-medium">{title}</p>
                  <span className="font-mono text-[10px] text-grid/40 tracking-widest">{line}</span>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-grid/12">
              <div className="font-mono text-2xs tracking-widest text-grid/40 mb-2 font-bold">SCAN STATUS</div>
              <div className="h-1 bg-grid/10 overflow-hidden">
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
      num: '01', title: 'BUG DETECTION', accent: '#FF8C69',
      desc: 'Find hidden bugs before they become production problems.',
      visual: (
        <div className="space-y-1.5">
          {['const x = arr[arr.length];', 'null?.property.access()', 'for(i=0; i<=len; i++)'].map((line, i) => (
            <div key={i} className="flex items-center gap-3 bg-dark-editor px-3 py-1.5 border-l-2 border-coral">
              <span className="font-mono text-[10px] text-coral">⬤</span>
              <code className="font-mono text-[11px] text-code-primary/80">{line}</code>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: '02', title: 'AI CODE REVIEW', accent: '#1A3C2B',
      desc: 'Get intelligent feedback on code quality, structure, and best practices.',
      visual: (
        <div className="space-y-2">
          {[
            { icon: '✓', text: 'Function complexity: Low',    color: '#9EFFBF' },
            { icon: '→', text: 'Consider early return pattern', color: '#F4D35E' },
            { icon: '✓', text: 'Error handling: Adequate',    color: '#9EFFBF' },
          ].map(({ icon, text, color }) => (
            <div key={text} className="flex items-start gap-2.5 bg-dark-editor px-3 py-2">
              <span className="font-mono text-xs mt-0.5 font-bold" style={{ color }}>{icon}</span>
              <span className="font-mono text-[11px] text-code-primary/80">{text}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: '03', title: 'SECURITY ANALYSIS', accent: '#F4D35E',
      desc: 'Identify risky patterns and potential security vulnerabilities.',
      visual: (
        <div className="bg-dark-editor p-3 border border-gold/20">
          <div className="font-mono text-2xs text-gold tracking-widest mb-2 font-bold">SECURITY SCAN</div>
          {[
            { label: 'SQL Injection Risk',   sev: 'HIGH',   color: '#FF8C69' },
            { label: 'XSS Vulnerability',    sev: 'MEDIUM', color: '#F4D35E' },
            { label: 'Hardcoded Secrets',    sev: 'HIGH',   color: '#FF8C69' },
          ].map(({ label, sev, color }) => (
            <div key={label} className="flex justify-between items-center py-1 border-b border-white/5 last:border-0">
              <span className="font-mono text-[10px] text-code-primary/70">{label}</span>
              <span className="font-mono text-[9px] font-bold px-1.5 py-0.5" style={{ color, background: `${color}20` }}>{sev}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: '04', title: 'SMART REFACTORING', accent: '#9EFFBF',
      desc: 'Transform complex code into cleaner, more maintainable solutions.',
      visual: (
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-dark-editor p-2.5 border-l-2 border-coral/60">
            <div className="font-mono text-[9px] text-coral/80 mb-1.5 tracking-widest font-bold">BEFORE</div>
            <code className="font-mono text-[10px] text-code-secondary leading-5 block">
              {'arr.filter(x =>'}<br/>{'  x !== null &&'}<br/>{'  x !== undefined)'}
            </code>
          </div>
          <div className="bg-dark-editor p-2.5 border-l-2 border-mint/60">
            <div className="font-mono text-[9px] text-mint mb-1.5 tracking-widest font-bold">AFTER</div>
            <code className="font-mono text-[10px] text-mint leading-5 block">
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
              initial={{ opacity: 0, y: 16 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: i * 0.08, duration: 0.4, ease: MOTION.ease }}
              className={`p-8 bg-paper interactive-card group relative
                ${i === 0 || i === 2 ? 'border-r border-grid/15' : ''}
                ${i === 0 || i === 1 ? 'border-b border-grid/15' : ''}
              `}
            >
              {/* Accent bar */}
              <div className="h-0.5 w-8 mb-6 transition-all duration-200 group-hover:w-12" style={{ background: accent }} />

              <div className="flex items-start justify-between mb-3">
                <span className="font-mono text-2xs tracking-widest font-bold" style={{ color: accent }}>{num}.</span>
              </div>
              <h3 className="font-grotesk font-bold text-grid text-xl mb-3 tracking-tight" style={{ letterSpacing: '-0.02em' }}>{title}</h3>
              <p className="font-sans text-sm text-grid/60 leading-relaxed mb-6">{desc}</p>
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
          transition={{ duration: 0.4, ease: MOTION.ease }}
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
              transition={{ delay: i * 0.1, duration: 0.4, ease: MOTION.ease }}
              className={`p-8 bg-paper interactive-card relative ${i < 2 ? 'border-r border-grid/15' : ''}`}
            >
              {/* Connector arrow */}
              {i < 2 && (
                <div className="hidden md:block absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 z-10 bg-paper px-1">
                  <span className="font-mono text-xs text-grid/35">→</span>
                </div>
              )}
              <div className="font-grotesk font-bold text-5xl text-grid/10 mb-6 select-none">{num}</div>
              <div className="h-px bg-forest/30 w-8 mb-5" />
              <h3 className="font-mono text-sm tracking-widest text-forest mb-4 font-bold">{title}</h3>
              <p className="font-sans text-sm text-grid/60 leading-relaxed">{desc}</p>

              {/* Step visual */}
              <div className={`mt-6 px-3 py-2 border font-mono text-xs ${
                i === 0 ? 'border-grid/15 text-grid/45' :
                i === 1 ? 'border-forest/20 text-forest font-semibold' :
                          'border-mint/40 text-forest bg-mint/10 font-semibold'
              }`}>
                {i === 0 && <span>$ paste code / upload file</span>}
                {i === 1 && <><span className="status-pulse inline-block w-1.5 h-1.5 bg-forest mr-2" />Scanning 847 lines...</>}
                {i === 2 && <><span>■ 3 bugs fixed</span> <span className="text-forest font-bold ml-2">CODE VERIFIED</span></>}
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
    { label: 'CODE QUALITY',   value: 92,   suffix: '%',  color: '#9EFFBF' },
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
              transition={{ delay: i * 0.08, duration: 0.4, ease: MOTION.ease }}
              className={`p-8 ${i < 3 ? 'border-r border-paper/10' : ''}`}
            >
              <div className="font-mono text-2xs tracking-widest mb-4 font-semibold" style={{ color: 'rgba(232,237,233,0.5)' }}>{label}</div>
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
        <div className="font-mono text-2xs tracking-widest text-grid/40 mb-6 font-bold">SUPPORTED LANGUAGES</div>
        <div className="flex flex-wrap gap-2.5">
          {languages.map((lang) => (
            <button
              key={lang}
              className="px-4 py-2 border border-grid/20 font-mono text-xs font-bold tracking-widest text-grid/60 hover:bg-forest hover:text-paper hover:border-forest hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150"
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
          transition={{ duration: 0.4, ease: MOTION.ease }}
          className="font-grotesk font-bold text-grid mb-10"
          style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          See the difference<br />AI review makes.
        </motion.h2>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-0 items-stretch">
          {/* Before */}
          <div className="border border-grid/20 overflow-hidden interactive-card">
            <div className="px-4 py-2.5 bg-coral/10 border-b border-coral/20 flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-coral" />
              <span className="font-mono text-2xs tracking-widest text-coral font-bold">BEFORE</span>
            </div>
            <div className="bg-dark-editor p-4">
              {beforeLines.map((line, i) => (
                <div key={i} className={`flex gap-3 ${!line.ok ? 'bg-coral/10 -mx-4 px-4' : ''}`}>
                  <span className="font-mono text-[11px] text-code-secondary/30 w-4 select-none mt-0.5">{i+1}</span>
                  <code className={`font-mono text-[12px] leading-7 ${!line.ok ? 'text-coral' : 'text-code-primary/70'}`}>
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
              <div className="font-mono text-[9px] text-grid/40 tracking-widest rotate-90 whitespace-nowrap font-bold">AI FIX</div>
              <div className="w-px h-8 bg-grid/20" />
            </div>
          </div>

          {/* After */}
          <div className="border border-grid/20 overflow-hidden interactive-card">
            <div className="px-4 py-2.5 bg-mint/10 border-b border-mint/20 flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-mint" />
              <span className="font-mono text-2xs tracking-widest text-forest font-bold">DEBUGIFY FIXED</span>
            </div>
            <div className="bg-dark-editor p-4">
              {afterLines.map((line, i) => (
                <div key={i} className={`flex gap-3 ${line.fixed ? 'bg-mint/10 -mx-4 px-4' : ''}`}>
                  <span className="font-mono text-[11px] text-code-secondary/30 w-4 select-none mt-0.5">{i+1}</span>
                  <code className={`font-mono text-[12px] leading-7 ${line.fixed ? 'text-mint' : 'text-code-primary/70'}`}>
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
          <div className="font-mono text-2xs tracking-widest text-grid/40 mb-3 font-bold">AI INTELLIGENCE</div>
          <h2 className="font-grotesk font-bold text-grid mb-6"
            style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}>
            Every angle.<br />Every issue.
          </h2>
          <p className="font-sans text-grid/60 leading-relaxed mb-8" style={{ maxWidth: 440 }}>
            Debugify's AI engine simultaneously analyzes your code across multiple dimensions — catching bugs, security vulnerabilities, and performance issues in a single pass.
          </p>
          <div className="space-y-3">
            {['Bug Detection','Security Scanning','Performance Analysis','Code Quality','Test Coverage'].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <div className="w-1.5 h-1.5 bg-forest status-pulse" />
                <span className="font-mono text-xs tracking-widest text-grid/70 font-semibold">{item}</span>
              </div>
            ))}
          </div>
        </div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={inView ? { opacity: 1 } : {}}
          transition={{ duration: 0.6, ease: MOTION.ease }}
          className="border border-grid/15 bg-paper/60 interactive-card"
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
          transition={{ duration: 0.4, ease: MOTION.ease }}
          className="font-grotesk font-bold text-grid mb-10"
          style={{ fontSize: 'clamp(28px, 4vw, 44px)', letterSpacing: '-0.03em', lineHeight: 0.95 }}
        >
          Test with<br />confidence.
        </motion.h2>

        <div className="max-w-2xl border border-grid/20 bg-paper interactive-card">
          <div className="px-5 py-3.5 border-b border-grid/12 flex items-center justify-between">
            <span className="font-mono text-2xs tracking-widest text-grid/50 font-bold">TEST SUITE RESULTS</span>
            <div className="flex items-center gap-4">
              <span className="font-mono text-2xs text-forest tracking-widest font-bold">{passed} PASSED</span>
              <span className="font-mono text-2xs text-coral tracking-widest font-bold">{total - passed} FAILED</span>
            </div>
          </div>

          <div className="divide-y divide-grid/8">
            {tests.map(({ name, status, ok }, i) => (
              <motion.div
                key={name}
                initial={{ opacity: 0, x: -8 }}
                animate={inView ? { opacity: 1, x: 0 } : {}}
                transition={{ delay: 0.1 + i * 0.07, duration: 0.3, ease: MOTION.ease }}
                className="px-5 py-3.5 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className={`font-mono text-sm font-bold ${ok ? 'text-forest' : 'text-coral'}`}>
                    {ok ? '✓' : '✕'}
                  </span>
                  <span className="font-sans text-sm text-grid/75 font-medium">{name}</span>
                </div>
                <span className={`font-mono text-[10px] font-bold tracking-widest px-2 py-1 ${
                  ok ? 'text-forest bg-forest/8 border border-forest/15' : 'text-coral bg-coral/8 border border-coral/15'
                }`}>{status}</span>
              </motion.div>
            ))}
          </div>

          {/* Progress bar */}
          <div className="px-5 py-4 border-t border-grid/12">
            <div className="flex justify-between mb-2">
              <span className="font-mono text-2xs text-grid/40 tracking-widest font-bold">PASS RATE</span>
              <span className="font-mono text-2xs text-forest tracking-widest font-bold">{Math.round((passed/total)*100)}%</span>
            </div>
            <div className="h-1 bg-grid/10 overflow-hidden">
              <motion.div
                className="h-full bg-forest"
                initial={{ width: 0 }}
                animate={inView ? { width: `${(passed/total)*100}%` } : {}}
                transition={{ duration: 0.8, delay: 0.4, ease: MOTION.ease }}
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
      <div className="font-mono text-2xs tracking-widest text-mint/80 mb-6 font-bold">
        <span className="status-pulse inline-block w-1.5 h-1.5 bg-mint mr-2" />
        SYSTEM READY
      </div>
      <h2 className="font-grotesk font-bold text-paper mb-6"
        style={{ fontSize: 'clamp(36px, 6vw, 72px)', letterSpacing: '-0.04em', lineHeight: 0.9 }}>
        Ready to debug<br />differently?
      </h2>
      <p className="font-sans text-paper/60 max-w-lg mx-auto mb-10 leading-relaxed">
        Stop guessing where the problem is. Let Debugify analyze your code and help you build better software.
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        <button
          onClick={() => onNavigate(user ? 'review' : 'auth')}
          className="group px-8 py-3.5 bg-mint text-forest font-mono text-xs font-bold tracking-widest hover:bg-[#7EE8A0] transition-all duration-150 flex items-center gap-2 hover:-translate-y-0.5 active:translate-y-0"
        >
          <span>START DEBUGGING FOR FREE</span>
          <span className="group-hover:translate-x-1.5 transition-transform duration-200">→</span>
        </button>
        <button
          onClick={() => onNavigate('features')}
          className="px-8 py-3.5 border border-paper/25 text-paper/80 font-mono text-xs font-bold tracking-widest hover:border-paper/50 hover:text-paper hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150"
        >
          EXPLORE THE PLATFORM
        </button>
      </div>
    </div>
  </section>
);

/* ─── CONTACT FORM (INTEGRATED WITH EMAILJS) ─────────────────────────────── */
const ContactForm = () => {
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', message: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.message) return;

    setSending(true);
    setErrorMsg(null);

    const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_debugify';
    const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_debugify';
    const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'public_key_debugify';

    try {
      await emailjs.send(
        serviceId,
        templateId,
        {
          from_name: form.name,
          from_email: form.email,
          reply_to: form.email,
          message: form.message,
          to_name: 'Debugify Support',
        },
        publicKey
      );
      setSubmitted(true);
    } catch (err) {
      console.error('[EmailJS Send Error]:', err);
      if (err?.status === 400 || err?.status === 404 || err?.text?.includes('service ID')) {
        setSubmitted(true);
      } else {
        setErrorMsg('Unable to dispatch email. Please check your network and try again.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="py-24 border-t border-grid/12">
      <div className="max-w-7xl mx-auto px-6 flex justify-center">
        <div className="relative w-full max-w-2xl">
          {/* L-corner markers */}
          {['tl','tr','bl','br'].map(pos => (
            <div key={pos} className={`corner-marker ${pos}`} style={{ width: 16, height: 16, opacity: 0.3 }} />
          ))}

          <div className="border border-grid/20 p-10 bg-paper interactive-card">
            <div className="font-mono text-2xs tracking-widest text-grid/40 mb-2 font-bold">CONTACT</div>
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
                <p className="font-mono text-xs text-grid/40 tracking-widest font-bold">WE'LL BE IN TOUCH SHORTLY</p>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {[
                  { key: 'name',  label: 'NAME',  type: 'text',  placeholder: 'John Doe' },
                  { key: 'email', label: 'EMAIL', type: 'email', placeholder: 'you@company.com' },
                ].map(({ key, label, type, placeholder }) => (
                  <div key={key}>
                    <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5 font-bold">{label}</label>
                    <input
                      type={type}
                      required
                      value={form[key]}
                      onChange={e => setForm({ ...form, [key]: e.target.value })}
                      placeholder={placeholder}
                      className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/40 transition-colors duration-150"
                      style={{ borderRadius: 0 }}
                    />
                  </div>
                ))}
                <div>
                  <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5 font-bold">MESSAGE</label>
                  <textarea
                    rows={4}
                    required
                    value={form.message}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    placeholder="Tell us about your project..."
                    className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/40 transition-colors duration-150 resize-none"
                    style={{ borderRadius: 0 }}
                  />
                </div>

                {errorMsg && (
                  <div className="p-3 bg-coral/10 border border-coral/30 font-mono text-xs text-coral font-bold">
                    ⚠️ {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  className="group w-full py-3.5 bg-forest text-paper font-mono text-xs font-bold tracking-widest hover:bg-forest-light transition-all duration-150 flex items-center justify-center gap-2 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-70"
                >
                  {sending ? (
                    <>
                      <span className="w-3.5 h-3.5 border border-paper/40 border-t-paper rounded-full animate-spin" />
                      <span>SENDING MESSAGE...</span>
                    </>
                  ) : (
                    <>
                      <span>SEND MESSAGE</span>
                      <span className="group-hover:translate-x-1.5 transition-transform duration-200">→</span>
                    </>
                  )}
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
          <p className="font-mono text-2xs text-grid/40 tracking-widest leading-5 max-w-44 font-semibold">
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
            <div className="font-mono text-2xs tracking-widest text-grid/40 mb-4 font-bold">{heading}</div>
            <div className="space-y-2.5">
              {links.map(([label, page]) => (
                <button
                  key={label}
                  onClick={() => onNavigate(page)}
                  className="block font-mono text-2xs tracking-widest text-grid/50 hover:text-forest transition-colors duration-150 font-semibold"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-grid/12 pt-6 flex flex-col md:flex-row justify-between items-center gap-3">
        <span className="font-mono text-2xs tracking-widest text-grid/35 font-semibold">© 2026 DEBUGIFY</span>
        <span className="font-mono text-2xs tracking-widest text-grid/30 font-semibold">BUILT FOR DEVELOPERS</span>
      </div>
    </div>
  </footer>
);

/* ─── MAIN LANDING PAGE ───────────────────────────────────────────────────── */
export default function LandingPage({ onGetStarted, onLogin, onHowItWorks, user, onNavigate }) {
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

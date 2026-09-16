import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Format language names cleanly to avoid clipping or lowercased display.
 */
const formatLanguageName = (lang) => {
  if (!lang) return 'JavaScript';
  const l = lang.toLowerCase();
  if (l === 'javascript' || l === 'js') return 'JavaScript';
  if (l === 'typescript' || l === 'ts') return 'TypeScript';
  if (l === 'python' || l === 'py') return 'Python';
  if (l === 'java') return 'Java';
  if (l === 'cpp' || l === 'c++') return 'C++';
  if (l === 'c') return 'C';
  if (l === 'react' || l === 'jsx') return 'React JSX';
  if (l === 'nodejs' || l === 'node') return 'Node.js';
  if (l === 'go' || l === 'golang') return 'Go';
  if (l === 'rust') return 'Rust';
  if (l === 'php') return 'PHP';
  if (l === 'html') return 'HTML';
  if (l === 'css') return 'CSS';
  if (l === 'sql') return 'SQL';
  if (l === 'bash' || l === 'sh') return 'Bash';
  return lang.charAt(0).toUpperCase() + lang.slice(1);
};

/**
 * Dynamic Health Score & Status Logic
 */
const calculateHealthAndStatus = (bugsList = [], suggestionsList = [], rawHealthScore = null) => {
  const criticalBugs = bugsList.filter(
    (b) => b.severity?.toLowerCase() === 'critical' || b.severity?.toLowerCase() === 'error'
  );
  const warningBugs = bugsList.filter(
    (b) => b.severity?.toLowerCase() === 'warning'
  );
  const infoBugs = bugsList.filter(
    (b) => b.severity?.toLowerCase() === 'info' || b.severity?.toLowerCase() === 'suggestion'
  );

  let score = 100;
  let status = 'EXCELLENT';
  let statusColor = '#247A52'; // Mint/Green

  if (criticalBugs.length > 0) {
    score = Math.max(40, 65 - (criticalBugs.length - 1) * 15);
    status = 'ATTENTION REQUIRED';
    statusColor = '#C94F3D'; // Coral/Red
  } else if (warningBugs.length >= 3) {
    score = 70;
    status = 'NEEDS REVIEW';
    statusColor = '#A36A00'; // Gold/Amber
  } else if (warningBugs.length > 0) {
    score = Math.max(85, 95 - warningBugs.length * 5);
    status = 'HEALTHY';
    statusColor = '#247A52';
  } else if (infoBugs.length > 0) {
    score = 95;
    status = 'EXCELLENT';
    statusColor = '#247A52';
  } else {
    score = 100;
    status = 'EXCELLENT';
    statusColor = '#247A52';
  }

  // Use raw score if explicitly provided by AI and bugs exist
  if (rawHealthScore !== null && !isNaN(Number(rawHealthScore)) && bugsList.length > 0) {
    const parsedRaw = Number(rawHealthScore) <= 10 ? Number(rawHealthScore) * 10 : Number(rawHealthScore);
    if (parsedRaw < score) score = parsedRaw;
  }

  return {
    score,
    status,
    statusColor,
    criticalCount: criticalBugs.length,
    warningCount: warningBugs.length,
    suggestionCount: infoBugs.length + (suggestionsList ? suggestionsList.length : 0),
  };
};

/**
 * Technical Minimalist AI Review Results Panel.
 */
const ReviewPanel = ({ review, loading, error, isStale, selectedLanguage, onApplyFix }) => {
  const [appliedKey, setAppliedKey] = useState(null);
  const [errorKey, setErrorKey] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const [loadingStep, setLoadingStep] = useState(0);
  const [showOptimizationSnippet, setShowOptimizationSnippet] = useState(null);

  // Sequential loading step progress
  useEffect(() => {
    if (loading) {
      setLoadingStep(0);
      const interval = setInterval(() => {
        setLoadingStep((prev) => (prev < 4 ? prev + 1 : prev));
      }, 650);
      return () => clearInterval(interval);
    }
  }, [loading]);

  const handleApplyFixClick = (key, findingItem) => {
    const success = onApplyFix(findingItem);
    if (success) {
      setAppliedKey(key);
      setErrorKey(null);
      setToastMessage('✓ Fix applied successfully');
      setTimeout(() => {
        setAppliedKey(null);
        setToastMessage(null);
      }, 3500);
    } else {
      setErrorKey(key);
      setAppliedKey(null);
      setTimeout(() => {
        setErrorKey(null);
      }, 4000);
    }
  };

  // ─── STATE 1: LOADING STATE ─────────────────────────────────────────────
  if (loading) {
    const steps = [
      'Parsing source code',
      'Detecting potential bugs',
      'Analyzing security & memory leaks',
      'Checking algorithmic complexity',
      'Synthesizing architectural review',
    ];

    return (
      <div className="h-full flex flex-col justify-center p-8 bg-paper relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-forest opacity-40 scan-line" />
        <div className="max-w-md mx-auto w-full">
          <div className="flex items-center gap-3 mb-6">
            <span className="w-2 h-2 bg-[#247A52] rounded-none status-pulse" />
            <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B]">
              DEBUGIFY AI IS ANALYZING...
            </span>
          </div>

          <div className="space-y-3.5 border border-[#3A3A38]/25 p-6 bg-white shadow-none">
            {steps.map((step, idx) => {
              const isCompleted = idx < loadingStep;
              const isActive = idx === loadingStep;
              return (
                <div key={step} className="flex items-center gap-3">
                  {isCompleted ? (
                    <span className="font-mono text-xs text-[#247A52] font-bold">✓</span>
                  ) : isActive ? (
                    <span className="w-2 h-2 bg-[#247A52] status-pulse flex-shrink-0" />
                  ) : (
                    <span className="font-mono text-xs text-[#5A5A57]/40">○</span>
                  )}
                  <span
                    className={`font-mono text-xs tracking-wide ${
                      isCompleted
                        ? 'text-[#1A3C2B] font-bold'
                        : isActive
                        ? 'text-[#247A52] font-bold'
                        : 'text-[#5A5A57]/60'
                    }`}
                  >
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ─── STATE 2: ERROR STATE ───────────────────────────────────────────────
  if (error) {
    return (
      <div className="h-full flex items-center justify-center p-8 bg-paper">
        <div className="max-w-md w-full border border-[#C94F3D]/40 bg-white p-8 border-l-4 border-l-[#C94F3D]">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-[#C94F3D] font-mono text-sm font-bold">⚠️ SYSTEM ERROR</span>
          </div>
          <h3 className="font-grotesk font-bold text-lg text-[#1A3C2B] mb-2">
            Analysis Request Failed
          </h3>
          <p className="font-sans text-sm text-[#3A3A38] leading-relaxed mb-4">
            {typeof error === 'string'
              ? error
              : 'Something went wrong during analysis. Please check your connection and try again.'}
          </p>
          <div className="font-mono text-2xs tracking-widest text-[#5A5A57]">
            VERIFY SERVER LOGS • PORT 5000
          </div>
        </div>
      </div>
    );
  }

  // ─── STATE 3: BEFORE ANALYSIS (EMPTY STATE) ─────────────────────────────
  if (!review) {
    return (
      <div className="h-full flex flex-col justify-center items-center p-8 bg-paper text-center">
        <div className="w-full max-w-md border border-[#3A3A38]/25 bg-white p-8 relative shadow-none">
          <div className="corner-marker tl" />
          <div className="corner-marker tr" />
          <div className="corner-marker bl" />
          <div className="corner-marker br" />

          <div className="w-12 h-12 bg-forest flex items-center justify-center mx-auto mb-5 text-paper font-mono text-xl">
            ⚡
          </div>

          <h3 className="font-grotesk font-bold text-xl text-[#1A3C2B] mb-3 tracking-tight">
            READY TO ANALYZE YOUR CODE
          </h3>

          <p className="font-sans text-sm text-[#3A3A38] leading-relaxed mb-8">
            Paste your code in the editor on the left and click{' '}
            <strong className="text-[#1A3C2B]">"Analyze Code"</strong> to receive a complete AI-powered review.
          </p>

          <div className="border-t border-[#3A3A38]/15 pt-6 grid grid-cols-2 gap-3 text-left">
            {[
              'Bug Detection',
              'Security Analysis',
              'Performance Review',
              'Code Quality',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <span className="font-mono text-xs text-[#247A52] font-bold">✓</span>
                <span className="font-mono text-2xs tracking-wider text-[#1A3C2B] font-bold">
                  {item}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ─── STATE 4: RESULTS STATE ─────────────────────────────────────────────
  const bugsList = Array.isArray(review.bugs) ? review.bugs : [];
  const suggestionsList = Array.isArray(review.suggestions) ? review.suggestions : [];

  const { score, status, statusColor, criticalCount, warningCount, suggestionCount } =
    calculateHealthAndStatus(bugsList, suggestionsList, review.healthScore);

  const displayLang = formatLanguageName(review.detectedLanguage || review.selectedLanguage || selectedLanguage);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6 bg-paper">
      {/* ── 0. Stale Analysis Banner ── */}
      {isStale && (
        <div className="border border-[#A36A00]/40 bg-[#FFFBEB] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-base">⚠️</span>
            <span className="font-mono text-xs font-bold text-[#A36A00] tracking-wider uppercase">
              CODE CHANGED — RUN ANALYSIS TO UPDATE REPORT
            </span>
          </div>
          <span className="font-mono text-[10px] text-[#A36A00]/80 tracking-widest uppercase">
            PREVIOUS ANALYSIS
          </span>
        </div>
      )}

      {/* ── 1. Language Mismatch Alert ── */}
      {review.languageMismatch && (
        <div className="border border-[#A36A00]/40 bg-[#FFFBEB] p-4 flex items-start gap-3">
          <span className="text-base">⚠️</span>
          <div>
            <div className="font-mono text-xs font-bold text-[#A36A00] tracking-wider uppercase">
              LANGUAGE MISMATCH DETECTED
            </div>
            <p className="font-sans text-xs text-[#3A3A38] mt-1">
              Selected: <strong className="text-[#1A3C2B]">{formatLanguageName(review.selectedLanguage)}</strong> • Detected:{' '}
              <strong className="text-[#1A3C2B]">{displayLang}</strong>
            </p>
          </div>
        </div>
      )}

      {/* ── 2. Top Header & Health Score (NO TEXT CLIPPING) ── */}
      <div className="border border-[#3A3A38]/25 bg-white p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-none">
        <div className="flex-1 min-w-0 pr-2">
          <div className="font-mono text-2xs tracking-widest text-[#1A3C2B] font-bold mb-1.5 uppercase">
            SYSTEM ANALYSIS REPORT
          </div>
          {/* Fix text clipping: py-1 block overflow-visible leading-tight */}
          <h2 className="font-grotesk font-bold text-xl sm:text-2xl text-[#1A3C2B] leading-tight tracking-normal block text-left overflow-visible py-1">
            {displayLang} Architecture Review
          </h2>
          <p className="font-sans text-xs text-[#5A5A57] mt-1.5 leading-relaxed">
            Automated deep inspection completed successfully.
          </p>
        </div>

        {/* Health Score Box */}
        <div className="border border-[#3A3A38]/25 bg-paper p-5 text-center sm:text-right min-w-[140px] flex-shrink-0 shadow-none">
          <div className="font-mono text-[10px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            HEALTH SCORE
          </div>
          <div className="font-grotesk font-bold text-3xl md:text-4xl" style={{ color: statusColor }}>
            {score}
            <span className="text-xs text-[#5A5A57]/60 font-mono ml-1"> / 100</span>
          </div>
        </div>
      </div>

      {/* ── 3. Summary Metrics Row ── */}
      <div className="border border-[#3A3A38]/25 bg-white grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-[#3A3A38]/15 shadow-none">
        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            BUGS
          </div>
          <div className="font-grotesk font-bold text-2xl md:text-3xl text-[#C94F3D]">
            {criticalCount}
          </div>
        </div>

        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            WARNINGS
          </div>
          <div className="font-grotesk font-bold text-2xl md:text-3xl text-[#A36A00]">
            {warningCount}
          </div>
        </div>

        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            SUGGESTIONS
          </div>
          <div className="font-grotesk font-bold text-2xl md:text-3xl text-[#1A3C2B]">
            {suggestionCount}
          </div>
        </div>

        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            STATUS
          </div>
          <div
            className="font-mono font-bold text-xs md:text-sm tracking-wider mt-2"
            style={{ color: statusColor }}
          >
            {status}
          </div>
        </div>
      </div>

      {/* ── 4. Complexity Cards (PERFORMANCE ANALYSIS) ── */}
      <div className="space-y-3">
        <div className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
          PERFORMANCE ANALYSIS
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Time Complexity Card */}
          <div className="border border-[#3A3A38]/25 bg-white p-7 sm:p-8 shadow-none">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-base">⏱️</span>
              <span className="font-mono text-[11px] tracking-widest text-[#1A3C2B] font-bold uppercase">
                TIME COMPLEXITY
              </span>
            </div>
            <div className="font-grotesk font-bold text-3xl sm:text-4xl text-[#1A3C2B] mb-3">
              {review.timeComplexity || 'O(N × M)'}
            </div>
            <p className="font-sans text-sm sm:text-base text-[#3A3A38] opacity-90 leading-relaxed">
              {review.timeComplexityExplanation ||
                'Primary workflow complexity. Iterates through N users and accesses dependent M records during processing.'}
            </p>
          </div>

          {/* Space Complexity Card */}
          <div className="border border-[#3A3A38]/25 bg-white p-7 sm:p-8 shadow-none">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-base">💾</span>
              <span className="font-mono text-[11px] tracking-widest text-[#1A3C2B] font-bold uppercase">
                SPACE COMPLEXITY
              </span>
            </div>
            <div className="font-grotesk font-bold text-3xl sm:text-4xl text-[#1A3C2B] mb-3">
              {review.spaceComplexity || 'O(N + M)'}
            </div>
            <p className="font-sans text-sm sm:text-base text-[#3A3A38] opacity-90 leading-relaxed">
              {review.spaceComplexityExplanation ||
                'The application creates collection arrays that store data proportional to users (N) and orders (M).'}
            </p>
          </div>
        </div>
      </div>

      {/* ── 5. AI FINDINGS ── */}
      <div className="border border-[#3A3A38]/25 bg-white p-7 space-y-5 shadow-none">
        <div className="flex items-center justify-between border-b border-[#3A3A38]/15 pb-4">
          <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
            AI FINDINGS
          </span>
          <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
            {bugsList.length} ISSUES DETECTED
          </span>
        </div>

        {bugsList.length > 0 ? (
          <div className="space-y-4">
            {bugsList.map((bug, idx) => {
              const isCritical =
                bug.severity?.toLowerCase() === 'critical' || bug.severity?.toLowerCase() === 'error';
              const isWarning = bug.severity?.toLowerCase() === 'warning';

              const badgeColor = isCritical
                ? 'bg-[#C94F3D]/10 border-[#C94F3D]/40 text-[#C94F3D]'
                : isWarning
                ? 'bg-[#A36A00]/10 border-[#A36A00]/40 text-[#A36A00]'
                : 'bg-[#1A3C2B]/10 border-[#1A3C2B]/40 text-[#1A3C2B]';

              const cardKey = `bug-${idx}`;
              const isApplied = appliedKey === cardKey;
              const hasError = errorKey === cardKey;

              return (
                <div key={cardKey} className="border border-[#3A3A38]/20 bg-paper p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`font-mono text-[10px] font-bold px-2 py-0.5 border ${badgeColor}`}>
                      {bug.severity ? bug.severity.toUpperCase() : 'ISSUE'}{' '}
                      {bug.line ? `• LINE ${bug.line}` : ''}
                    </span>
                    {(bug.fix || bug.searchText) && (
                      <button
                        onClick={() => handleApplyFixClick(cardKey, bug)}
                        className={`px-3 py-1 font-mono text-[10px] tracking-wider transition-colors duration-150 ${
                          isApplied
                            ? 'bg-[#247A52] text-white font-bold'
                            : 'bg-[#1A3C2B] hover:bg-[#2A5C40] text-paper'
                        }`}
                      >
                        {isApplied ? '✓ APPLIED' : 'APPLY FIX TO EDITOR'}
                      </button>
                    )}
                  </div>

                  <p className="font-sans text-sm font-semibold text-[#1A3C2B] leading-relaxed">
                    {bug.description || bug.issue}
                  </p>

                  {/* Status / Error Toast Banner */}
                  {isApplied && (
                    <div className="bg-[#247A52]/10 border border-[#247A52]/30 p-2.5 font-mono text-xs text-[#247A52] font-bold flex items-center gap-2">
                      <span>✓</span>
                      <span>Fix applied successfully</span>
                    </div>
                  )}

                  {hasError && (
                    <div className="bg-[#C94F3D]/10 border border-[#C94F3D]/30 p-2.5 font-mono text-xs text-[#C94F3D] font-bold flex items-center gap-2">
                      <span>⚠️</span>
                      <span>Unable to apply fix automatically. The code may have changed.</span>
                    </div>
                  )}

                  {bug.fix && (
                    <div className="bg-[#161A18] border border-[#3A3A38]/30 p-3 font-mono text-xs text-[#9EFFBF] overflow-x-auto">
                      <div className="text-[9px] text-[#9AA39C] mb-1 tracking-widest uppercase">
                        SUGGESTED FIX:
                      </div>
                      <code>{bug.fix}</code>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-2 space-y-3">
            {[
              '✓ No critical bugs detected',
              '✓ No security vulnerabilities found',
              '✓ Code structure is valid',
              '✓ Review completed successfully',
            ].map((finding) => (
              <div key={finding} className="flex items-center gap-3 p-3 bg-paper border border-[#3A3A38]/15">
                <span className="font-mono text-sm text-[#247A52] font-bold">✓</span>
                <span className="font-sans text-sm font-semibold text-[#1A3C2B]">
                  {finding.replace('✓ ', '')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 6. AI RECOMMENDATIONS (DYNAMIC FROM CURRENT ANALYSIS) ── */}
      <div className="border border-[#3A3A38]/25 bg-white p-7 space-y-5 shadow-none">
        <div className="flex items-center justify-between border-b border-[#3A3A38]/15 pb-4">
          <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
            AI RECOMMENDATIONS
          </span>
          <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
            {suggestionsList.length > 0
              ? `${suggestionsList.length} OPTIMIZATION${suggestionsList.length > 1 ? 'S' : ''}`
              : 'NO OPTIMIZATIONS'}
          </span>
        </div>

        {suggestionsList.length > 0 ? (
          suggestionsList.map((suggestion, idx) => {
            const cardKey = `opt-${idx}`;
            const isApplied = appliedKey === cardKey;
            const hasError = errorKey === cardKey;
            const [expandedOpt, setExpandedOpt] = [
              showOptimizationSnippet === cardKey,
              (val) => setShowOptimizationSnippet(val ? cardKey : false),
            ];

            return (
              <div key={cardKey} className="border border-[#3A3A38]/20 bg-paper p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 border border-[#1A3C2B]/30 bg-[#1A3C2B]/10 text-[#1A3C2B]">
                    SEVERITY: {(suggestion.severity || 'OPTIMIZATION').toUpperCase()}
                    {suggestion.line ? ` • LINE ${suggestion.line}` : ''}
                  </span>
                  <span className="font-mono text-2xs text-[#5A5A57] font-bold">
                    {suggestion.impact
                      ? `FUNCTION IMPACT: ${suggestion.impact}`
                      : suggestion.line
                      ? `LINE IMPACT: ${suggestion.line}`
                      : ''}
                  </span>
                </div>

                <h4 className="font-grotesk font-bold text-base text-[#1A3C2B]">
                  PERFORMANCE SUGGESTION
                </h4>

                <p className="font-sans text-sm text-[#3A3A38] leading-relaxed">
                  {suggestion.description}
                </p>

                {suggestion.recommendation && (
                  <p className="font-sans text-xs text-[#5A5A57] leading-relaxed">
                    <strong className="text-[#1A3C2B]">Recommendation:</strong>{' '}
                    {suggestion.recommendation}
                  </p>
                )}

                {/* Status / Error Toast Banner */}
                {isApplied && (
                  <div className="bg-[#247A52]/10 border border-[#247A52]/30 p-2.5 font-mono text-xs text-[#247A52] font-bold flex items-center gap-2">
                    <span>✓</span>
                    <span>Optimization applied successfully</span>
                  </div>
                )}

                {hasError && (
                  <div className="bg-[#C94F3D]/10 border border-[#C94F3D]/30 p-2.5 font-mono text-xs text-[#C94F3D] font-bold flex items-center gap-2">
                    <span>⚠️</span>
                    <span>Unable to apply optimization automatically. The code may have changed.</span>
                  </div>
                )}

                {(suggestion.fix || suggestion.searchText) && (
                  <div className="pt-2">
                    <button
                      onClick={() => setExpandedOpt(!expandedOpt)}
                      className="px-4 py-2 bg-[#1A3C2B] text-paper font-mono text-2xs font-bold tracking-widest hover:bg-[#2A5C40] transition-colors duration-150 flex items-center gap-2"
                    >
                      <span>{expandedOpt ? 'HIDE OPTIMIZATION ▲' : 'VIEW OPTIMIZATION →'}</span>
                    </button>
                  </div>
                )}

                {expandedOpt && (suggestion.fix || suggestion.searchText) && (
                  <div className="mt-3 bg-[#161A18] border border-[#3A3A38]/30 p-4 font-mono text-xs text-[#9EFFBF] space-y-3 overflow-x-auto">
                    <div className="text-[9px] text-[#9AA39C] tracking-widest uppercase">
                      SUGGESTED IMPROVEMENT:
                    </div>
                    <pre className="text-xs leading-relaxed text-[#E8EDE9]">
                      {suggestion.fix || suggestion.replaceText}
                    </pre>

                    <button
                      onClick={() => handleApplyFixClick(cardKey, suggestion)}
                      className={`mt-2 px-3 py-1.5 font-mono text-2xs font-bold tracking-widest transition-colors duration-150 ${
                        isApplied
                          ? 'bg-[#247A52] text-white'
                          : 'bg-[#247A52] hover:bg-[#1B6B46] text-paper'
                      }`}
                    >
                      {isApplied ? '✓ APPLIED TO EDITOR' : 'APPLY OPTIMIZATION TO EDITOR'}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="border border-[#3A3A38]/15 bg-paper p-6 text-center">
            <div className="flex items-center justify-center gap-2 mb-2">
              <span className="font-mono text-sm text-[#247A52] font-bold">✓</span>
              <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
                NO SIGNIFICANT OPTIMIZATION REQUIRED
              </span>
            </div>
            <p className="font-sans text-xs text-[#5A5A57] leading-relaxed">
              Current implementation does not show a significant performance optimization opportunity.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReviewPanel;

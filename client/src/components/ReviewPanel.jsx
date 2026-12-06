import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { complexityStatusLabel, complexityValueLabel, getComplexityPresentation } from '../utils/complexityDisplay.js';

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
 * Map a backend severity string to a colour class set for badge rendering.
 * Backend emits lowercase: "critical" | "high" | "medium" | "low"
 */
const severityBadgeClass = (severity) => {
  const s = (severity || '').toLowerCase();
  if (s === 'critical' || s === 'error')
    return 'bg-[#C94F3D]/10 border-[#C94F3D]/40 text-[#C94F3D]';
  if (s === 'high')
    return 'bg-[#C94F3D]/10 border-[#C94F3D]/40 text-[#C94F3D]';
  if (s === 'medium' || s === 'warning')
    return 'bg-[#A36A00]/10 border-[#A36A00]/40 text-[#A36A00]';
  // low / info / optimization
  return 'bg-[#1A3C2B]/10 border-[#1A3C2B]/40 text-[#1A3C2B]';
};

/**
 * Map a backend status string to a hex colour for inline styles.
 * Backend emits: "EXCELLENT" | "GOOD" | "NEEDS WORK" | "CRITICAL"
 */
const statusColor = (status) => {
  const s = (status || '').toUpperCase();
  if (s === 'EXCELLENT' || s === 'GOOD') return '#247A52';
  if (s === 'FAIR' || s === 'NEEDS WORK') return '#A36A00';
  return '#C94F3D'; // CRITICAL or unknown
};

const validationOutcomeLabel = (outcome) => ({
  passed: 'syntax validation passed',
  improved: 'existing syntax errors improved',
  'unchanged-errors': 'pre-existing syntax errors remain unchanged',
  regression: 'new syntax errors were detected',
  unsupported: 'syntax validation is unsupported for this language',
  unavailable: 'syntax validation is unavailable',
  timeout: 'syntax validation timed out',
  error: 'syntax validation failed',
}[outcome] || 'syntax validation outcome is unknown');

/**
 * Technical Minimalist AI Review Results Panel.
 *
 * Props:
 *   review          – The raw API response object (or null before first analysis)
 *   loading         – Boolean: analysis in progress
 *   error           – String error message, or null
 *   isStale         – Boolean: code changed since last analysis
 *   selectedLanguage– Currently selected language key
 *   onApplyFix      – Callback(finding) → boolean: apply fix to editor
 *   onRetry         – Callback(): re-run the last analysis (for the error card retry button)
 */
const ReviewPanel = ({
  review,
  loading,
  error,
  requestState = 'idle',
  onCancelReview,
  isStale,
  selectedLanguage,
  onApplyFix,
  onApplyAllFixes,
  onUndo,
  canUndo,
  lastFixValidation,
  onReAnalyze,
  onRetry,
}) => {
  const [appliedKey, setAppliedKey] = useState(null);
  const [errorKey, setErrorKey] = useState(null);
  const [fixErrorMessage, setFixErrorMessage] = useState(null);
  const [busyFixKey, setBusyFixKey] = useState(null);
  const [fixValidationInfo, setFixValidationInfo] = useState({});
  const [loadingStep, setLoadingStep] = useState(0);
  const [showOptimizationSnippet, setShowOptimizationSnippet] = useState(null);
  const complexityPresentation = getComplexityPresentation(review);

  // Apply All state
  const [isApplyingAll, setIsApplyingAll] = useState(false);
  const [applySummary, setApplySummary] = useState(null);
  const [showSkippedDetails, setShowSkippedDetails] = useState(false);
  const [appliedCardKeys, setAppliedCardKeys] = useState({});
  const [skippedCardKeys, setSkippedCardKeys] = useState({});

  // Reset apply summary and card badges when a new analysis arrives
  const analysisId = review?.id || review?.analysisId || review?._id || review?.createdAt || null;
  useEffect(() => {
    setAppliedCardKeys({});
    setSkippedCardKeys({});
    setApplySummary(null);
    setShowSkippedDetails(false);
    setAppliedKey(null);
    setErrorKey(null);
    setFixErrorMessage(null);
    setBusyFixKey(null);
    setFixValidationInfo({});
  }, [analysisId]);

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

  // Extract findings list safely
  const findingsList = Array.isArray(review?.findings)
    ? review.findings
    : Array.isArray(review?.bugs)
    ? review.bugs
    : [];

  const applicableFindings = findingsList.filter((finding, idx) => {
    const key = `finding-${idx}`;
    const isAutomatic = finding.patch === undefined
      ? Boolean(!finding.isManual && !finding.manual && (finding.fixedCode || finding.replaceText || finding.searchText))
      : finding.patch?.status === 'ready' && !finding.isManual && !finding.manual;
    return isAutomatic && !appliedCardKeys[key] && !(finding.id && appliedCardKeys[finding.id]) &&
      !skippedCardKeys[key] && !(finding.id && skippedCardKeys[finding.id]);
  });
  const allApplied = findingsList.length > 0 && applicableFindings.length === 0;

  const handleApplyFixClick = async (key, findingItem) => {
    setBusyFixKey(key);
    try {
      const result = onApplyFix ? await onApplyFix(findingItem) : { success: false, reason: 'Automatic fix handling is unavailable.' };
      const success = typeof result === 'boolean' ? result : Boolean(result?.success);
      if (success) {
        setAppliedKey(key);
        setAppliedCardKeys((prev) => ({
          ...prev,
          [key]: true,
          ...(findingItem.id ? { [findingItem.id]: true } : {}),
        }));
        if (result?.transaction) {
          setFixValidationInfo((prev) => ({ ...prev, [key]: result.transaction }));
        }
        setErrorKey(null);
        setFixErrorMessage(null);
        setTimeout(() => setAppliedKey(null), 3500);
      } else {
        setErrorKey(key);
        setFixErrorMessage(typeof result === 'object' ? result.reason : null);
        setAppliedKey(null);
        setTimeout(() => {
          setErrorKey(null);
          setFixErrorMessage(null);
        }, 4000);
      }
    } finally {
      setBusyFixKey(null);
    }
  };

  const handleApplyAllClick = async () => {
    if (isApplyingAll || !onApplyAllFixes || findingsList.length === 0) return;
    setIsApplyingAll(true);
    try {
      const res = await onApplyAllFixes(applicableFindings);
      if (!res) return;

      if (res.rolledBack) {
        setApplySummary({
          rolledBack: true,
          error: res.error || 'Syntax validation failed',
          appliedCount: 0,
          skippedCount: res.skipped?.length || 0,
          skipped: res.skipped || [],
        });
      } else if (res.cancelled) {
        setApplySummary({
          rolledBack: false,
          rejected: true,
          error: 'Application cancelled; no editor changes were made.',
          appliedCount: 0,
          skippedCount: res.skipped?.length || 0,
          skipped: res.skipped || [],
        });
      } else if (res.success) {
        const newApplied = { ...appliedCardKeys };
        (res.applied || []).forEach((f) => {
          const idx = findingsList.indexOf(f);
          if (idx !== -1) newApplied[`finding-${idx}`] = true;
          if (f.id) newApplied[f.id] = true;
        });

        const newSkipped = { ...skippedCardKeys };
        (res.skipped || []).forEach((item) => {
          const idx = findingsList.indexOf(item.finding);
          if (idx !== -1) newSkipped[`finding-${idx}`] = item.reason;
          if (item.finding?.id) newSkipped[item.finding.id] = item.reason;
        });

        setAppliedCardKeys(newApplied);
        setSkippedCardKeys(newSkipped);
        setApplySummary({
          rolledBack: false,
          appliedCount: res.applied?.length || 0,
          skippedCount: res.skipped?.length || 0,
          skipped: res.skipped || [],
          validationOutcome: res.validationOutcome,
          validationStatus: res.validationStatus,
          validationWarning: res.validationWarning,
          correctnessWarning: res.correctnessWarning,
        });
      } else if (res.noValidFixes) {
        setApplySummary({
          rolledBack: false,
          rejected: true,
          error: res.error || 'No fixes could be safely applied.',
          appliedCount: 0,
          skippedCount: res.skipped?.length || 0,
          skipped: res.skipped || [],
        });
      } else {
        setApplySummary({
          rolledBack: false,
          rejected: true,
          error: res.error || 'Fixes were rejected because the editor or review changed during validation.',
          appliedCount: 0,
          skippedCount: res.skipped?.length || 0,
          skipped: res.skipped || [],
        });
      }
    } catch (err) {
      console.error('[ReviewPanel ApplyAll Error]:', err);
    } finally {
      setIsApplyingAll(false);
    }
  };

  const handleUndoClick = () => {
    if (onUndo) {
      const result = onUndo();
      if (result?.success === false) {
        setApplySummary((current) => ({
          ...(current || { appliedCount: 0, skippedCount: 0, skipped: [] }),
          rejected: true,
          error: result.reason || 'Undo was rejected because the source changed after the fix.',
        }));
        return;
      }
      setAppliedCardKeys({});
      setSkippedCardKeys({});
      setApplySummary({ undone: true, appliedCount: 0, skippedCount: 0, skipped: [] });
    }
  };

  // ─── STATE 1: LOADING STATE ───────────────────────────────────────────────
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
          {onCancelReview && (
            <button onClick={onCancelReview} className="mt-5 px-4 py-2 border border-[#C94F3D]/50 text-[#C94F3D] hover:bg-[#C94F3D]/5 font-mono text-xs font-bold tracking-widest">
              CANCEL REVIEW
            </button>
          )}
        </div>
      </div>
    );
  }

  // ─── STATE 2: ERROR STATE ─────────────────────────────────────────────────
  if (error) {
    return (
      <div className="h-full flex items-center justify-center p-8 bg-paper">
        <div className="max-w-md w-full border border-[#C94F3D]/40 bg-white p-8 border-l-4 border-l-[#C94F3D]">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-[#C94F3D] font-mono text-sm font-bold">⚠️ ANALYSIS ERROR</span>
          </div>
          <h3 className="font-grotesk font-bold text-lg text-[#1A3C2B] mb-2">
            {error?.kind === 'timeout' ? 'Analysis Timed Out' : error?.kind === 'network' ? 'Connection Failed' : error?.kind === 'rate-limit' ? 'Review Service Rate Limited' : 'Analysis Request Failed'}
          </h3>
          <p className="font-sans text-sm text-[#3A3A38] leading-relaxed mb-5">
            {typeof error === 'string' ? error : error?.message || 'Something went wrong during analysis. Please check your connection and try again.'}
          </p>
          {/* Retry button — only shown if the parent provides onRetry */}
          {onRetry && (
            <button
              onClick={onRetry}
              className="px-4 py-2 bg-[#1A3C2B] hover:bg-[#2A5C40] text-paper font-mono text-xs font-bold tracking-widest transition-colors duration-150"
            >
              ↺ RETRY ANALYSIS
            </button>
          )}
          <div className="font-mono text-2xs tracking-widest text-[#5A5A57] mt-4">
            VERIFY SERVER LOGS • PORT 5000
          </div>
        </div>
      </div>
    );
  }

  // ─── STATE 3: BEFORE ANALYSIS (EMPTY STATE) ───────────────────────────────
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
            {requestState === 'cancelled' ? 'REVIEW CANCELLED' : requestState === 'outdated' ? 'SOURCE CHANGED' : 'READY TO ANALYZE YOUR CODE'}
          </h3>

          <p className="font-sans text-sm text-[#3A3A38] leading-relaxed mb-8">
            {requestState === 'cancelled'
              ? 'Analysis was cancelled. Your editor contents were preserved. You can start a new review whenever you are ready.'
              : requestState === 'outdated'
                ? 'The source or language changed during analysis. The old request was stopped; analyze the current editor contents to review them.'
                : <>Paste your code in the editor on the left and click <strong className="text-[#1A3C2B]">"Analyze Code"</strong> to receive a complete AI-powered review.</>}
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

  // ─── STATE 4: RESULTS STATE ───────────────────────────────────────────────

  if (isStale) {
    return (
      <div className="h-full flex flex-col justify-center items-center p-8 bg-paper text-center">
        <div className="w-full max-w-xl border border-[#A36A00]/40 bg-white p-8">
          <div className="font-mono text-xs font-bold tracking-widest text-[#A36A00] mb-3">REVIEW SNAPSHOT IS OUT OF DATE</div>
          <h3 className="font-grotesk font-bold text-xl text-[#1A3C2B] mb-3">Updated code has not been reviewed</h3>
          <p className="font-sans text-sm text-[#3A3A38] leading-relaxed mb-6">
            Previous findings, complexity estimates, and health scores are hidden because the editor content or language changed. Re-review the current source to generate an up-to-date report.
          </p>
          {lastFixValidation && (
            <div className="border border-[#3A3A38]/20 bg-paper p-3 mb-5 text-left">
              <p className="font-mono text-[10px] font-bold text-[#1A3C2B]">
                LAST FIX TRANSACTION: Applied {lastFixValidation.applied?.length || 0}; skipped {lastFixValidation.skipped?.length || 0}. {validationOutcomeLabel(lastFixValidation.validationOutcome)}.
              </p>
              <p className="font-sans text-[10px] text-[#5A5A57] mt-1">Syntax checking does not verify functional correctness or security.</p>
              {lastFixValidation.validationWarning && <p className="font-sans text-[10px] text-[#A36A00] mt-1">{lastFixValidation.validationWarning}</p>}
              {lastFixValidation.skipped?.length > 0 && (
                <ul className="mt-2 space-y-1 text-[10px] text-[#5A5A57]">
                  {lastFixValidation.skipped.map((item, index) => <li key={`${item.findingId || 'skipped'}-${index}`}>{item.findingId || 'Fix'}: {item.reason}</li>)}
                </ul>
              )}
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            {onReAnalyze && (
              <button onClick={onReAnalyze} className="px-4 py-2 bg-[#1A3C2B] hover:bg-[#2A5C40] text-paper font-mono text-xs font-bold tracking-widest">
                RE-REVIEW UPDATED CODE
              </button>
            )}
            {canUndo && onUndo && (
              <button onClick={handleUndoClick} disabled={isApplyingAll} className="px-4 py-2 border border-[#1A3C2B]/30 bg-white text-[#1A3C2B] hover:bg-[#1A3C2B]/10 disabled:opacity-50 font-mono text-xs font-bold tracking-widest">
                UNDO LAST FIX
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Use backend-computed values exclusively. The backend guarantees these fields
  // are derived from the actual findings and are always consistent.

  const recommendationsList = Array.isArray(review.recommendations)
    ? review.recommendations
    : Array.isArray(review.suggestions)
    ? review.suggestions
    : [];

  // Backend-computed counters and score — bind directly, never recompute
  const score = typeof review.score === 'number' ? review.score
    : typeof review.healthScore === 'number' ? review.healthScore
    : null;
  const reviewStatus = review.status || null;
  const bugsCount = typeof review.bugsCount === 'number' ? review.bugsCount : null;
  const warningsCount = typeof review.warningsCount === 'number' ? review.warningsCount : null;
  const suggestionsCount =
    typeof review.suggestionsCount === 'number' ? review.suggestionsCount : null;
  const scoreBreakdown = review.scoreBreakdown && typeof review.scoreBreakdown === 'object'
    ? review.scoreBreakdown
    : null;

  // Colour for score and status
  const scoreStatusColor = statusColor(reviewStatus);

  const displayLang = formatLanguageName(
    review.detectedLanguage || review.selectedLanguage || selectedLanguage
  );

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

      {/* ── 2. Top Header & Health Score ── */}
      <div className="border border-[#3A3A38]/25 bg-white p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-none">
        <div className="flex-1 min-w-0 pr-2">
          <div className="font-mono text-2xs tracking-widest text-[#1A3C2B] font-bold mb-1.5 uppercase">
            SYSTEM ANALYSIS REPORT
          </div>
          <h2 className="font-grotesk font-bold text-xl sm:text-2xl text-[#1A3C2B] leading-tight tracking-normal block text-left overflow-visible py-1">
            {displayLang} Architecture Review
          </h2>
          {review.summary && (
            <p className="font-sans text-xs text-[#5A5A57] mt-1.5 leading-relaxed">
              {review.summary}
            </p>
          )}
          {!review.summary && (
            <p className="font-sans text-xs text-[#5A5A57] mt-1.5 leading-relaxed">
              Automated deep inspection completed successfully.
            </p>
          )}
        </div>

        {/* Health Score Box — only rendered when backend provided a score */}
        {score !== null && (
          <div className="border border-[#3A3A38]/25 bg-paper p-5 text-center sm:text-right min-w-[140px] flex-shrink-0 shadow-none">
            <div className="font-mono text-[10px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
              HEALTH SCORE
            </div>
            <div
              className="font-grotesk font-bold text-3xl md:text-4xl"
              style={{ color: scoreStatusColor }}
            >
              {score}
              <span className="text-xs text-[#5A5A57]/60 font-mono ml-1">/ 100</span>
            </div>
            <p className="mt-2 max-w-52 font-sans text-[10px] leading-relaxed text-[#5A5A57]">
              Heuristic estimate; not a correctness or security guarantee.
            </p>
          </div>
        )}
      </div>

      {/* ── 3. Summary Metrics Row — strictly bound to backend values ── */}
      <div className="border border-[#3A3A38]/25 bg-white grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-[#3A3A38]/15 shadow-none">
        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            BUGS
          </div>
          <div className="font-grotesk font-bold text-2xl md:text-3xl text-[#C94F3D]">
            {/* bugsCount: critical + high severity findings */}
            {bugsCount !== null ? bugsCount : '—'}
          </div>
        </div>

        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            WARNINGS
          </div>
          <div className="font-grotesk font-bold text-2xl md:text-3xl text-[#A36A00]">
            {/* warningsCount: medium + low severity findings */}
            {warningsCount !== null ? warningsCount : '—'}
          </div>
        </div>

        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            SUGGESTIONS
          </div>
          <div className="font-grotesk font-bold text-2xl md:text-3xl text-[#1A3C2B]">
            {suggestionsCount !== null ? suggestionsCount : '—'}
          </div>
        </div>

        <div className="p-5">
          <div className="font-mono text-[11px] tracking-widest text-[#5A5A57] uppercase font-bold mb-1">
            STATUS
          </div>
          <div
            className="font-mono font-bold text-xs md:text-sm tracking-wider mt-2"
            style={{ color: scoreStatusColor }}
          >
            {reviewStatus || '—'}
          </div>
        </div>
      </div>

      {scoreBreakdown && (
        <section className="border border-[#3A3A38]/25 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-[11px] font-bold tracking-widest text-[#1A3C2B] uppercase">HEALTH SCORE BREAKDOWN</h3>
            <span className="font-mono text-[10px] text-[#5A5A57]">HEURISTIC ESTIMATE</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-[#5A5A57]">
            {Object.entries(scoreBreakdown.severityCounts || {}).map(([severity, count]) => (
              <span key={severity}>{severity.toUpperCase()}: {count}</span>
            ))}
          </div>
          <div className="space-y-1">
            {(scoreBreakdown.deductions || []).map((deduction, index) => (
              <div key={`${deduction.severity}-${index}`} className="flex flex-wrap justify-between gap-2 text-xs text-[#3A3A38]">
                <span>{deduction.reason} ({deduction.severity}, {deduction.certainty})</span>
                <span className="font-mono">−{deduction.amount}</span>
              </div>
            ))}
            <div className="flex justify-between gap-2 border-t border-[#3A3A38]/15 pt-2 text-xs text-[#3A3A38]">
              <span>Optional recommendations</span><span className="font-mono">−{scoreBreakdown.recommendationDeduction ?? 0}</span>
            </div>
            <p className="pt-1 text-right font-mono text-[10px] text-[#5A5A57]">
              100 starting points − {scoreBreakdown.totalDeduction} deductions = {scoreBreakdown.beforeCaps} before caps
            </p>
          </div>
          {!!scoreBreakdown.caps?.length && (
            <div className="space-y-1 border-l-2 border-[#C94F3D]/50 pl-3">
              {scoreBreakdown.caps.map((cap, index) => (
                <p key={`${cap.maximum}-${index}`} className="text-xs text-[#5A5A57]">Maximum {cap.maximum}: {cap.reason}</p>
              ))}
              <p className="font-mono text-[10px] text-[#C94F3D]">Strictest cap applied: {scoreBreakdown.appliedCap}</p>
            </div>
          )}
          <div className="flex justify-between border-t border-[#3A3A38]/15 pt-2 font-mono text-xs font-bold text-[#1A3C2B]">
            <span>FINAL SCORE</span><span>{scoreBreakdown.finalScore} / 100 · {scoreBreakdown.status}</span>
          </div>
          <p className="font-sans text-[10px] leading-relaxed text-[#5A5A57]">This heuristic summarizes reported findings. It does not prove code correctness, safety, or security.</p>
        </section>
      )}

      {/* ── 4. Complexity Cards ── */}
      {complexityPresentation && (
        <div className="space-y-3">
          <div className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
            PERFORMANCE ANALYSIS
          </div>
          <div className="font-mono text-[10px] tracking-wider text-[#5A5A57]">
            {complexityStatusLabel(complexityPresentation.original.status)} · {complexityPresentation.original.target || 'Submitted snippet'}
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
                {complexityValueLabel(complexityPresentation.original.timeComplexity, true)}
              </div>
              {complexityPresentation.original.timeComplexity?.explanation && (
                <p className="font-sans text-sm sm:text-base text-[#3A3A38] opacity-90 leading-relaxed">
                  {complexityPresentation.original.timeComplexity.explanation}
                </p>
              )}
              {complexityPresentation.original.timeComplexity?.cases && Object.values(complexityPresentation.original.timeComplexity.cases).some(Boolean) && (
                <dl className="mt-4 space-y-1 font-sans text-sm text-[#3A3A38]">
                  {Object.entries(complexityPresentation.original.timeComplexity.cases).filter(([, value]) => value).map(([name, value]) => (
                    <div key={name} className="flex justify-between gap-3"><dt className="capitalize">{name.replace('Case', '')} case</dt><dd className="font-mono">{value}</dd></div>
                  ))}
                </dl>
              )}
              {complexityPresentation.original.timeComplexity?.assumptions?.length > 0 && <p className="mt-3 text-sm text-[#5A5A57]">Assumptions: {complexityPresentation.original.timeComplexity.assumptions.join('; ')}</p>}
            </div>

            {/* Space Complexity Card */}
            <div className="border border-[#3A3A38]/25 bg-white p-7 sm:p-8 shadow-none">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-base">💾</span>
                <span className="font-mono text-[11px] tracking-widest text-[#1A3C2B] font-bold uppercase">
                  AUXILIARY SPACE COMPLEXITY
                </span>
              </div>
              <div className="font-grotesk font-bold text-3xl sm:text-4xl text-[#1A3C2B] mb-3">
                {complexityValueLabel(complexityPresentation.original.auxiliarySpace, false)}
              </div>
              {complexityPresentation.original.auxiliarySpace?.explanation && (
                <p className="font-sans text-sm sm:text-base text-[#3A3A38] opacity-90 leading-relaxed">
                  {complexityPresentation.original.auxiliarySpace.explanation}
                </p>
              )}
              {complexityPresentation.original.auxiliarySpace?.assumptions?.length > 0 && <p className="mt-3 text-sm text-[#5A5A57]">Assumptions: {complexityPresentation.original.auxiliarySpace.assumptions.join('; ')}</p>}
            </div>
          </div>
          {complexityPresentation.corrected && (
            <div className="border border-[#3A3A38]/25 bg-[#F8F7F3] p-5 space-y-3">
              <div className="font-mono text-[11px] tracking-widest text-[#1A3C2B] font-bold uppercase">PROPOSED CORRECTED COMPLEXITY · ESTIMATE · {complexityStatusLabel(complexityPresentation.corrected.status)}</div>
              {complexityPresentation.corrected.basis && <p className="text-sm text-[#3A3A38]">{complexityPresentation.corrected.basis}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><span className="font-mono text-[10px] text-[#5A5A57]">TIME</span><div className="font-grotesk font-bold text-xl text-[#1A3C2B]">{complexityValueLabel(complexityPresentation.corrected.timeComplexity, true)}</div></div>
                <div><span className="font-mono text-[10px] text-[#5A5A57]">AUXILIARY SPACE</span><div className="font-grotesk font-bold text-xl text-[#1A3C2B]">{complexityValueLabel(complexityPresentation.corrected.auxiliarySpace, false)}</div></div>
              </div>
              <p className="font-sans text-xs text-[#5A5A57]">Estimate for the proposed correction; not measured or verified.</p>
            </div>
          )}
        </div>
      )}

      {/* ── 5. AI FINDINGS — count matches number of rendered cards ── */}
      <div className="border border-[#3A3A38]/25 bg-white p-7 space-y-5 shadow-none">
        <div className="flex flex-wrap items-center justify-between border-b border-[#3A3A38]/15 pb-4 gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
              AI FINDINGS
            </span>
            <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
              {/* Count always matches the number of rendered cards */}
              {findingsList.length} {findingsList.length === 1 ? 'ISSUE' : 'ISSUES'} DETECTED
            </span>
          </div>

          {/* APPLY ALL FIXES BUTTON */}
          <div className="flex items-center gap-2">
            {canUndo && !applySummary && onUndo && (
              <button
                onClick={handleUndoClick}
                disabled={isApplyingAll}
                className="px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider uppercase border border-[#1A3C2B]/30 bg-white text-[#1A3C2B] hover:bg-[#1A3C2B]/10 disabled:opacity-50"
              >
                UNDO LAST FIX
              </button>
            )}
            {applicableFindings.length > 0 && <button
              onClick={handleApplyAllClick}
              disabled={isApplyingAll || busyFixKey !== null}
              title="Apply all remaining safe, non-conflicting automatic fixes"
              className={`px-3.5 py-1.5 font-mono text-[11px] font-bold tracking-wider uppercase transition-colors duration-150 flex items-center gap-2 border ${
                allApplied
                  ? 'bg-[#247A52] text-white border-[#247A52] cursor-default'
                  : findingsList.length === 0
                  ? 'bg-[#1A3C2B]/30 text-paper/60 border-[#1A3C2B]/30 cursor-not-allowed'
                  : isApplyingAll
                  ? 'bg-[#2A5C40] text-paper border-[#2A5C40] cursor-wait'
                  : 'bg-[#1A3C2B] hover:bg-[#2A5C40] text-paper border-[#1A3C2B]'
              }`}
            >
              {isApplyingAll ? (
                <>
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    className="inline-block w-2.5 h-2.5 border border-paper/40 border-t-paper rounded-full"
                  />
                  <span>VALIDATING & APPLYING...</span>
                </>
              ) : allApplied ? (
                <span>✓ ALL FIXES APPLIED</span>
              ) : (
                <span>⚡ APPLY ALL FIXES</span>
              )}
            </button>}
          </div>
        </div>

        {/* ── Summary Toast / Banner ── */}
        {applySummary && (
          <div
            className={`p-4 border font-mono text-xs space-y-2.5 ${
              applySummary.rolledBack || applySummary.rejected
                ? 'border-[#C94F3D]/50 bg-[#FFF5F5] text-[#C94F3D]'
                : 'border-[#247A52]/40 bg-[#F4F9F6] text-[#1A3C2B]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm">{applySummary.rolledBack ? '⚠️' : '✓'}</span>
                <span className="font-bold tracking-wide">
                  {applySummary.rolledBack
                    ? 'Fixes rolled back: confirmed syntax errors were introduced'
                    : applySummary.rejected
                    ? applySummary.error || 'Fixes were rejected'
                    : applySummary.undone
                    ? 'Undo complete: the exact pre-application source was restored'
                    : applySummary.appliedCount === 0
                    ? 'No fixes were applied'
                    : `Applied ${applySummary.appliedCount} ${
                        applySummary.appliedCount === 1 ? 'fix' : 'fixes'
                      }${applySummary.skippedCount ? `; partial success, ${applySummary.skippedCount} skipped` : ''}; ${validationOutcomeLabel(applySummary.validationOutcome)}`}
                </span>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {!applySummary.rolledBack && !applySummary.rejected && !applySummary.undone && onUndo && canUndo && (
                  <button
                    onClick={handleUndoClick}
                    className="px-2.5 py-1 bg-white border border-[#1A3C2B]/30 hover:bg-[#1A3C2B]/10 text-[#1A3C2B] font-bold text-2xs uppercase tracking-wider transition-colors duration-150"
                  >
                    ↺ UNDO
                  </button>
                )}
                {!applySummary.rolledBack && !applySummary.rejected && !applySummary.undone && onReAnalyze && (
                  <button
                    onClick={onReAnalyze}
                    className="px-2.5 py-1 bg-[#1A3C2B] hover:bg-[#2A5C40] text-paper font-bold text-2xs uppercase tracking-wider transition-colors duration-150 flex items-center gap-1.5"
                  >
                    <span>⚡ RE-RUN ANALYSIS →</span>
                  </button>
                )}
              </div>
            </div>

            {(applySummary.rolledBack || applySummary.rejected || applySummary.validationWarning) && (applySummary.error || applySummary.validationWarning) && (
              <div className="text-[11px] bg-white/90 p-2.5 border border-[#C94F3D]/30 text-[#C94F3D] font-sans leading-relaxed">
                <strong>{applySummary.validationWarning ? 'Validation note:' : 'Reason:'}</strong> {applySummary.error || applySummary.validationWarning}
              </div>
            )}
            {!applySummary.rolledBack && !applySummary.rejected && applySummary.correctnessWarning && (
              <p className="text-[10px] font-sans text-[#5A5A57]">{applySummary.correctnessWarning}</p>
            )}

            {applySummary.skipped?.length > 0 && (
              <div className="pt-0.5">
                <button
                  onClick={() => setShowSkippedDetails(!showSkippedDetails)}
                  className="text-[11px] underline text-[#5A5A57] hover:text-[#1A3C2B] cursor-pointer"
                >
                  {showSkippedDetails
                    ? 'Hide skipped details ▲'
                    : `View ${applySummary.skipped.length} skipped ${
                        applySummary.skipped.length === 1 ? 'detail' : 'details'
                      } ▼`}
                </button>

                {showSkippedDetails && (
                  <div className="mt-2 p-3 bg-white border border-[#3A3A38]/15 space-y-1.5 max-h-44 overflow-y-auto">
                    {applySummary.skipped.map((s, idx) => (
                      <div key={idx} className="text-[11px] text-[#5A5A57] flex items-start gap-1.5">
                        <span className="text-[#A36A00] font-bold">•</span>
                        <span>
                          <strong>{String(s.status || 'skipped').toUpperCase()} · Line {s.finding?.line || '?'}:</strong> {s.reason}
                          {s.finding?.issue ? ` — "${s.finding.issue}"` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {findingsList.length > 0 ? (
          <div className="space-y-4">
            {findingsList.map((finding, idx) => {
              const cardKey = `finding-${idx}`;
              const isApplied =
                appliedKey === cardKey ||
                appliedCardKeys[cardKey] ||
                (finding.id && appliedCardKeys[finding.id]);
              const skippedReason =
                skippedCardKeys[cardKey] ||
                (finding.id && skippedCardKeys[finding.id]);
              const hasError = errorKey === cardKey;
              const isManualFix = Boolean(finding.isManual || finding.manual || (finding.patch && finding.patch.status !== 'ready'));
              const hasApplicablePatch = finding.patch === undefined
                ? Boolean(!finding.isManual && !finding.manual && (finding.searchText || finding.fixedCode || finding.fixedLine || finding.replaceText))
                : finding.patch?.status === 'ready';
              const badge = severityBadgeClass(finding.severity);

              return (
                <div
                  key={cardKey}
                  className={`border p-5 space-y-3 transition-all duration-150 ${
                    isApplied
                      ? 'border-[#247A52]/40 bg-[#F7F9F7] opacity-80'
                      : 'border-[#3A3A38]/20 bg-paper'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-mono text-[10px] font-bold px-2 py-0.5 border ${badge}`}>
                        {(finding.severity || 'ISSUE').toUpperCase()}
                        {finding.category ? ` • ${finding.category.toUpperCase()}` : ''}
                        {finding.startLine && finding.endLine && finding.startLine !== finding.endLine
                          ? ` • LINES ${finding.startLine}-${finding.endLine}`
                          : finding.line > 0
                          ? ` • LINE ${finding.line}`
                          : ''}
                      </span>
                      {finding.issueType && (
                        <span className={`font-mono text-[10px] font-bold px-2 py-0.5 border ${finding.issueType === 'bug' ? 'border-[#C94F3D]/40 bg-[#C94F3D]/10 text-[#C94F3D]' : 'border-[#A36A00]/40 bg-[#FFFBEB] text-[#A36A00]'}`}>
                          {finding.issueType === 'bug' ? 'CONFIRMED DEFECT' : 'CONTEXTUAL RISK'}
                        </span>
                      )}
                      {String(finding.category || '').toLowerCase() === 'security' && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 border border-[#C94F3D]/40 bg-[#C94F3D]/10 text-[#C94F3D]">
                          SECURITY VULNERABILITY
                        </span>
                      )}
                      {finding.certainty === 'context-dependent' && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 border border-[#A36A00]/40 bg-[#FFFBEB] text-[#A36A00]">
                          CONTEXT-DEPENDENT
                        </span>
                      )}
                      {isApplied && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 border border-[#247A52]/40 bg-[#247A52]/10 text-[#247A52]">
                          ✓ APPLIED
                        </span>
                      )}
                      {!isApplied && skippedReason && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 border border-[#A36A00]/40 bg-[#FFFBEB] text-[#A36A00]">
                          SKIPPED: {skippedReason}
                        </span>
                      )}
                      {!isApplied && !skippedReason && isManualFix && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 border border-[#A36A00]/40 bg-[#FFFBEB] text-[#A36A00]">
                          MANUAL FIX NEEDED
                        </span>
                      )}
                    </div>

                    {hasApplicablePatch && (
                      <button
                        onClick={() => handleApplyFixClick(cardKey, finding)}
                        disabled={isApplied || isManualFix || busyFixKey !== null || isApplyingAll}
                        className={`px-3 py-1 font-mono text-[10px] tracking-wider transition-colors duration-150 ${
                          isApplied
                            ? 'bg-[#247A52] text-white font-bold cursor-default'
                            : isManualFix
                            ? 'bg-[#5A5A57]/20 text-[#5A5A57] border border-[#5A5A57]/30 cursor-not-allowed'
                            : 'bg-[#1A3C2B] hover:bg-[#2A5C40] text-paper'
                        }`}
                      >
                        {busyFixKey === cardKey ? 'VALIDATING...' : isApplied ? '✓ APPLIED' : isManualFix ? 'MANUAL FIX' : 'VALIDATE & APPLY FIX'}
                      </button>
                    )}
                  </div>

                  <p className="font-sans text-sm font-semibold text-[#1A3C2B] leading-relaxed">
                    {finding.issue || finding.description || ''}
                  </p>

                  {finding.fix && (
                    <p className="font-sans text-xs text-[#5A5A57] leading-relaxed">
                      <strong className="text-[#1A3C2B]">Fix:</strong> {finding.fix}
                    </p>
                  )}
                  {finding.patch === null && finding.patchReason && (
                    <p className="font-mono text-[10px] text-[#A36A00] leading-relaxed">
                      AUTOMATIC PATCH UNAVAILABLE: {finding.patchReason}
                    </p>
                  )}

                  {/* Applied / error feedback */}
                  {isApplied && (
                    <div className="bg-[#247A52]/10 border border-[#247A52]/30 p-2.5 font-mono text-xs text-[#247A52] font-bold flex items-center gap-2">
                      <span>✓</span>
                      <span>
                        Fix applied; {validationOutcomeLabel(fixValidationInfo[cardKey]?.validationOutcome)}. Syntax checking does not verify functionality or security.
                      </span>
                    </div>
                  )}
                  {hasError && (
                    <div className="bg-[#C94F3D]/10 border border-[#C94F3D]/30 p-2.5 font-mono text-xs text-[#C94F3D] font-bold flex items-center gap-2">
                      <span>⚠️</span>
                      <span>{fixErrorMessage || 'Unable to apply this fix automatically.'}</span>
                    </div>
                  )}

                  {/* Code snippet for the fix */}
                  {(finding.fixedCode || finding.replaceText) && (
                    <div className="bg-[#161A18] border border-[#3A3A38]/30 p-3 font-mono text-xs text-[#9EFFBF] overflow-x-auto">
                      <div className="text-[9px] text-[#9AA39C] mb-1 tracking-widest uppercase">
                        SUGGESTED FIX:
                      </div>
                      <code>{finding.patch?.replacementCode || finding.fixedCode || finding.replaceText}</code>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-2 space-y-3">
            {[
              '✓ No critical findings detected in the submitted snippet',
              '✓ No security findings detected in the submitted snippet; this is not a security guarantee',
              '✓ No structural findings detected in the submitted snippet',
              '✓ Review completed for the submitted snippet',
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

      {/* ── 6. AI RECOMMENDATIONS ── */}
      <div className="border border-[#3A3A38]/25 bg-white p-7 space-y-5 shadow-none">
        <div className="flex items-center justify-between border-b border-[#3A3A38]/15 pb-4">
          <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B] uppercase">
            AI RECOMMENDATIONS
          </span>
          <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
            {recommendationsList.length > 0
              ? `${recommendationsList.length} RECOMMENDATION${recommendationsList.length > 1 ? 'S' : ''}`
              : 'NO RECOMMENDATIONS'}
          </span>
        </div>

        {recommendationsList.length > 0 ? (
          recommendationsList.map((rec, idx) => {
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
                    OPTIONAL RECOMMENDATION{rec.line > 0 ? ` • LINE ${rec.line}` : ''}
                  </span>
                  {rec.title && (
                    <span className="font-mono text-2xs text-[#5A5A57] font-bold">
                      {rec.title}
                    </span>
                  )}
                </div>

                <h4 className="font-grotesk font-bold text-base text-[#1A3C2B]">
                  RECOMMENDATION
                </h4>

                <p className="font-sans text-sm text-[#3A3A38] leading-relaxed">
                  {rec.description || rec.recommendation || ''}
                </p>

                {/* Applied / error feedback */}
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

                {/* View/apply optimization snippet */}
                {(rec.fix || rec.searchText || rec.replaceText) && (
                  <div className="pt-2">
                    <button
                      onClick={() => setExpandedOpt(!expandedOpt)}
                      className="px-4 py-2 bg-[#1A3C2B] text-paper font-mono text-2xs font-bold tracking-widest hover:bg-[#2A5C40] transition-colors duration-150 flex items-center gap-2"
                    >
                      <span>{expandedOpt ? 'HIDE OPTIMIZATION ▲' : 'VIEW OPTIMIZATION →'}</span>
                    </button>
                  </div>
                )}

                {expandedOpt && (rec.fix || rec.searchText || rec.replaceText) && (
                  <div className="mt-3 bg-[#161A18] border border-[#3A3A38]/30 p-4 font-mono text-xs text-[#9EFFBF] space-y-3 overflow-x-auto">
                    <div className="text-[9px] text-[#9AA39C] tracking-widest uppercase">
                      SUGGESTED IMPROVEMENT:
                    </div>
                    <pre className="text-xs leading-relaxed text-[#E8EDE9]">
                      {rec.fix || rec.replaceText}
                    </pre>

                    <button
                      onClick={() => handleApplyFixClick(cardKey, rec)}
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

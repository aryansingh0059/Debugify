import React from 'react';
import { motion } from 'framer-motion';
import Editor from '../components/Editor';
import ReviewPanel from '../components/ReviewPanel';
import { useCodeReview } from '../hooks/useCodeReview';
import api from '../api/axios';
import { applyFixes } from '../utils/applyFixes';
import { createUndoSnapshot, resolveUndo, runFixTransaction, tryAcquireFixOperation } from '../utils/fixTransaction';
import { isReviewSnapshotCurrent } from '../utils/reviewRequest';

/**
 * Language-to-filename mapping for the editor toolbar.
 */
const languageFileNames = {
  javascript: 'main.js',
  typescript: 'main.ts',
  python: 'main.py',
  java: 'Main.java',
  cpp: 'main.cpp',
  c: 'main.c',
  sql: 'query.sql',
  react: 'App.jsx',
  nodejs: 'server.js',
  go: 'main.go',
  rust: 'main.rs',
  php: 'index.php',
  html: 'index.html',
  css: 'styles.css',
  bash: 'script.sh',
  auto: 'source',
};

/**
 * Lightweight language detector — returns a language key based on code patterns.
 * Only used when language is set to "auto".
 */
const detectLanguageFromCode = (code) => {
  if (!code) return 'javascript';
  // SQL (check early — SQL keywords are very distinctive)
  if (/\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|CREATE\s+TABLE|ALTER\s+TABLE|UPDATE\s+\w+\s+SET|DELETE\s+FROM|GROUP\s+BY|HAVING|JOIN)\b/i.test(code)) return 'sql';
  // Java (check before general patterns like 'import' which overlap with Python)
  if (/public\s+class\s+\w+|public\s+static\s+void\s+main|System\.out\.println|import\s+java\./i.test(code)) return 'java';
  // C++ / C
  if (/#include\s*<(iostream|vector|string|algorithm|map|set|queue|stack)>|using\s+namespace\s+std|std::|cout\s*<</.test(code)) return 'cpp';
  if (/#include\s*<(stdio|stdlib|string|math)\.h>|printf\s*\(|scanf\s*\(|malloc\s*\(/.test(code)) return 'c';
  // Python
  if (/\bdef\s+\w+\s*\(|^\s*from\s+\w+\s+import|^\s*import\s+\w+|print\s*\(.*\)|elif\s+/m.test(code)) return 'python';
  // TypeScript
  if (/\binterface\s+\w+|:\s*(string|number|boolean|void)\b|type\s+\w+\s*=/.test(code)) return 'typescript';
  // React
  if (/import\s+React|useState\s*\(|useEffect\s*\(|<\w+\s+.*\/>/.test(code)) return 'react';
  // Node.js
  if (/require\s*\(|process\.env|module\.exports|app\.listen\s*\(/.test(code)) return 'nodejs';
  // JavaScript (generic — check last)
  if (/\b(const|let|var)\s+\w+|function\s+\w+|console\.log|=>\s*{?/.test(code)) return 'javascript';
  return 'javascript';
};

/**
 * ReviewPage — Technical Minimalist AI Debugging Workspace.
 * Implements high-contrast 2-panel layout, technical toolbar, Monaco editor,
 * solid Forest Green review button, and structured AI results panel.
 */
const ReviewPage = ({ 
  code, 
  setCode, 
  language, 
  setLanguage, 
  onBackToLanding 
}) => {
  const { review, loading, error, requestState, submitReview, cancelReview } = useCodeReview();
  const [lastAnalyzedCode, setLastAnalyzedCode] = React.useState(null);
  const [lastAnalyzedLanguage, setLastAnalyzedLanguage] = React.useState(null);
  const [reviewNeedsRefresh, setReviewNeedsRefresh] = React.useState(false);
  const [lastFixValidation, setLastFixValidation] = React.useState(null);
  // Keep the last snapshots so the retry button can re-run them without a new click
  const lastSnapshotRef = React.useRef({ code: null, language: null });
  const codeRef = React.useRef(code);
  const rawLanguageRef = React.useRef(language);
  const reviewSessionRef = React.useRef(null);
  const reviewedSnapshotRef = React.useRef(null);
  const operationRef = React.useRef(false);
  const analysisStartingRef = React.useRef(false);

  React.useEffect(() => { codeRef.current = code; }, [code]);
  React.useEffect(() => { rawLanguageRef.current = language; }, [language]);

  const handleEditorCodeChange = (nextCode) => {
    if (loading) {
      cancelReview('outdated');
      reviewSessionRef.current = null;
      analysisStartingRef.current = null;
    }
    codeRef.current = nextCode;
    setLastFixValidation(null);
    const currentLanguage = rawLanguageRef.current === 'auto' ? detectLanguageFromCode(nextCode) : rawLanguageRef.current;
    setReviewNeedsRefresh(lastAnalyzedCode !== null && (nextCode !== lastAnalyzedCode || currentLanguage !== lastAnalyzedLanguage));
    setCode(nextCode);
  };

  const handleLanguageChange = (e) => {
    if (loading) {
      cancelReview('outdated');
      reviewSessionRef.current = null;
      analysisStartingRef.current = null;
    }
    rawLanguageRef.current = e.target.value;
    setLastFixValidation(null);
    const nextLanguage = e.target.value === 'auto' ? detectLanguageFromCode(codeRef.current) : e.target.value;
    setReviewNeedsRefresh(lastAnalyzedCode !== null && (codeRef.current !== lastAnalyzedCode || nextLanguage !== lastAnalyzedLanguage));
    setLanguage(e.target.value);
  };

  // Resolve the effective language (auto-detect if set to "auto")
  const effectiveLanguage = language === 'auto' ? detectLanguageFromCode(code) : language;

  // Derived boolean: ONLY true if a previous successful analysis exists AND current code or language differs
  const isStale = Boolean(
    lastAnalyzedCode !== null &&
    (code !== lastAnalyzedCode || effectiveLanguage !== lastAnalyzedLanguage)
  );
  const reportIsStale = isStale || reviewNeedsRefresh;

  const runAnalysis = async (codeSnapshot, langSnapshot) => {
    if (analysisStartingRef.current || loading) return;
    const reqId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2);
    analysisStartingRef.current = reqId;
    lastSnapshotRef.current = { code: codeSnapshot, language: langSnapshot };
    reviewSessionRef.current = reqId;
    reviewedSnapshotRef.current = null;
    const result = await submitReview(codeSnapshot, langSnapshot, reqId, () => isReviewSnapshotCurrent(
      { code: codeSnapshot, language: langSnapshot, session: reqId },
      {
        code: codeRef.current,
        language: rawLanguageRef.current === 'auto' ? detectLanguageFromCode(codeRef.current) : rawLanguageRef.current,
        session: reviewSessionRef.current,
      }
    ));
    if (result && reviewSessionRef.current === reqId) {
      reviewedSnapshotRef.current = { code: codeSnapshot, language: langSnapshot, session: reqId, sourceId: result.reviewedSourceId };
      setLastAnalyzedCode(codeSnapshot);
      setLastAnalyzedLanguage(langSnapshot);
      setReviewNeedsRefresh(false);
    }
    if (analysisStartingRef.current === reqId) analysisStartingRef.current = null;
  };

  const handleReviewClick = async () => {
    if (code && code.trim().length >= 10) {
      await runAnalysis(code, effectiveLanguage);
    }
  };

  // Retry: re-run the last code+language snapshot
  const handleRetry = async () => {
    const { code: c, language: l } = lastSnapshotRef.current;
    if (c && l) {
      await runAnalysis(c, l);
    } else if (code && code.trim().length >= 10) {
      await runAnalysis(code, effectiveLanguage);
    }
  };

  const languageOptions = [
    ['auto', '🔍 Auto Detect'],
    ['javascript', 'JavaScript'],
    ['typescript', 'TypeScript'],
    ['python', 'Python'],
    ['java', 'Java'],
    ['cpp', 'C++'],
    ['c', 'C'],
    ['sql', 'SQL'],
    ['react', 'React JSX'],
    ['nodejs', 'Node.js'],
    ['go', 'Go'],
    ['rust', 'Rust'],
    ['php', 'PHP'],
    ['html', 'HTML'],
    ['css', 'CSS'],
    ['bash', 'Bash'],
  ];

  // Dynamic filename based on effective language
  const displayFileName = languageFileNames[effectiveLanguage] || languageFileNames[language] || 'source';

  // AI status derived from real state
  const aiStatus = loading ? 'ANALYZING' : error ? 'UNAVAILABLE' : 'ONLINE';
  const aiStatusColor = loading ? '#A36A00' : error ? '#C94F3D' : '#247A52';

  // Single-level guarded undo history
  const undoSnapshotRef = React.useRef(null);
  const [canUndo, setCanUndo] = React.useState(false);

  /**
   * Refactored single-fix handler sharing the exact applyFixes engine.
   */
  const confirmUnvalidatedFix = ({ validationOutcome, message }) => window.confirm(
    `Syntax validation could not confirm this change (${validationOutcome}).\n\n${message}\n\nApply anyway? Syntax validation does not verify functionality or security.`
  );

  const handleApplyFix = async (finding) => {
    if (!finding || !codeRef.current) return { success: false, reason: 'Editor source is unavailable.' };
    const releaseOperation = tryAcquireFixOperation(operationRef);
    if (!releaseOperation) return { success: false, reason: 'Another fix operation is already in progress.' };
    const source = codeRef.current;
    const languageSnapshot = language === 'auto' ? detectLanguageFromCode(source) : language;
    const reviewed = reviewedSnapshotRef.current;
    const sessionSnapshot = reviewSessionRef.current;
    const isSnapshotCurrent = () => codeRef.current === source &&
      (rawLanguageRef.current === 'auto' ? detectLanguageFromCode(codeRef.current) : rawLanguageRef.current) === languageSnapshot &&
      reviewSessionRef.current === sessionSnapshot;
    try {
      const transaction = await runFixTransaction({
        source,
        language: languageSnapshot,
        findings: [finding],
        apply: (_source, items, options) => applyFixes(_source, items, { ...options, language: languageSnapshot }),
        validateSyntax: async (candidate, selectedLanguage) => {
          const response = await api.post('/api/validate-syntax', { code: candidate, language: selectedLanguage });
          return response.data;
        },
        isSnapshotCurrent,
        reviewedSource: reviewed?.code,
        reviewedSourceId: reviewed?.sourceId,
        confirmUnvalidated: confirmUnvalidatedFix,
      });
      if (!transaction.success) {
        const rejection = Object.values(transaction.outcomes || {}).flat().find((entry) => entry.findingId === finding.id);
        return { success: false, reason: transaction.error || rejection?.reason || 'The fix transaction was rejected.', transaction };
      }
      if (!isSnapshotCurrent()) return { success: false, reason: 'Editor source changed before the fix could be committed.' };
      undoSnapshotRef.current = createUndoSnapshot({ before: source, after: transaction.newCode, language: languageSnapshot, reviewSession: sessionSnapshot });
      codeRef.current = transaction.newCode;
      setCanUndo(true);
      setReviewNeedsRefresh(true);
      setLastFixValidation(transaction);
      setCode(transaction.newCode);
      return { success: true, findingId: finding.id, transaction };
    } finally {
      releaseOperation();
    }
  };

  /**
   * Restores editor content prior to the last Apply action.
   */
  const handleUndo = () => {
    const snapshot = undoSnapshotRef.current;
    const currentLanguage = language === 'auto' ? detectLanguageFromCode(codeRef.current) : language;
    const result = operationRef.current
      ? { success: false, reason: 'Undo is unavailable while a fix operation is running.' }
      : resolveUndo(snapshot, codeRef.current, currentLanguage);
    if (result.success) {
      codeRef.current = result.code;
      setCode(result.code);
      setReviewNeedsRefresh(lastAnalyzedCode !== null && (result.code !== lastAnalyzedCode || currentLanguage !== lastAnalyzedLanguage));
      setLastFixValidation(null);
      undoSnapshotRef.current = null;
      setCanUndo(false);
      return result;
    }
    return result;
  };

  /**
   * Applies all valid, non-conflicting fixes with deterministic syntax check.
   */
  const handleApplyAllFixes = async (findings) => {
    if (operationRef.current) {
      return { success: false, status: 'rejected', error: 'Another fix operation is already in progress.', applied: [], skipped: [], outcomes: { applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] } };
    }
    if (!findings || findings.length === 0 || !codeRef.current) {
      return { success: false, status: 'rejected', applied: [], skipped: [], outcomes: { applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] }, noValidFixes: true };
    }
    const releaseOperation = tryAcquireFixOperation(operationRef);
    if (!releaseOperation) return { success: false, status: 'rejected', error: 'Another fix operation is already in progress.', applied: [], skipped: [], outcomes: { applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] } };
    const source = codeRef.current;
    const languageSnapshot = language === 'auto' ? detectLanguageFromCode(source) : language;
    const reviewed = reviewedSnapshotRef.current;
    const sessionSnapshot = reviewSessionRef.current;
    const isSnapshotCurrent = () =>
      codeRef.current === source &&
      (rawLanguageRef.current === 'auto' ? detectLanguageFromCode(codeRef.current) : rawLanguageRef.current) === languageSnapshot &&
      reviewSessionRef.current === sessionSnapshot;

    try {
      const prepared = applyFixes(source, findings, {
        reviewedSource: reviewed?.code,
        reviewedSourceId: reviewed?.sourceId,
        language: languageSnapshot,
      });
      if (!prepared.applied.length) {
        return { success: false, status: 'rejected', ...prepared, noValidFixes: true };
      }
      if (prepared.applied.length > 10 && !window.confirm(`Are you sure you want to apply all ${prepared.applied.length} fixes at once?`)) {
        const cancelledItems = prepared.outcomes.applied.map((item) => ({ ...item, status: 'skipped', reason: 'Application was cancelled at the confirmation prompt.' }));
        return {
          ...prepared,
          success: false,
          status: 'rejected',
          cancelled: true,
          applied: [],
          skipped: [...prepared.skipped, ...cancelledItems],
          outcomes: { ...prepared.outcomes, applied: [], skipped: [...prepared.outcomes.skipped, ...cancelledItems] },
        };
      }
      const transaction = await runFixTransaction({
        source,
        language: languageSnapshot,
        findings,
        apply: (_source, _findings, options) => applyFixes(_source, _findings, { ...options, language: languageSnapshot }),
        validateSyntax: async (candidate, selectedLanguage) => {
          const response = await api.post('/api/validate-syntax', { code: candidate, language: selectedLanguage });
          return response.data;
        },
        isSnapshotCurrent,
        reviewedSource: reviewed?.code,
        reviewedSourceId: reviewed?.sourceId,
        confirmUnvalidated: confirmUnvalidatedFix,
      });
      if (!transaction.success) return transaction;

      // Final synchronous guard ensures no editor/language/session mutation slipped in before commit.
      if (!isSnapshotCurrent()) {
        return { ...transaction, success: false, status: 'stale', applied: [], error: 'Editor state changed before the fixes could be committed.' };
      }
      undoSnapshotRef.current = createUndoSnapshot({ before: source, after: transaction.newCode, language: languageSnapshot, reviewSession: sessionSnapshot });
      codeRef.current = transaction.newCode;
      setCanUndo(true);
      setReviewNeedsRefresh(true);
      setLastFixValidation(transaction);
      setCode(transaction.newCode);
      return transaction;
    } finally {
      releaseOperation();
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-paper p-4 md:p-6 text-grid flex flex-col justify-between">
      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 mb-6">
        
        {/* ─── LEFT PANEL: SOURCE CODE ─── */}
        <div className="flex flex-col h-full space-y-3">
          {/* Section Header */}
          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B]">
              01 / SOURCE CODE
            </span>
            <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
              INPUT EDITOR
            </span>
          </div>

          {/* Editor Container with Technical Toolbar */}
          <div className="flex-1 flex flex-col border border-[#3A3A38]/30 bg-[#161A18] overflow-hidden min-h-[500px]">
            
            {/* Editor Toolbar */}
            <div className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-[#111512] border-b border-[#3A3A38]/30 gap-3">
              
              {/* Left Side: Editor Brand & Active File */}
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xs font-bold tracking-widest text-[#9AA39C]">
                  DEBUGIFY EDITOR
                </span>
                <div className="h-3 w-px bg-[#3A3A38]/40" />
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-[#247A52] rounded-none status-pulse" />
                  <span className="font-mono text-2xs tracking-wider text-[#E8EDE9]">
                    {displayFileName}
                  </span>
                </div>
              </div>

              {/* Right Side: Language Selector Dropdown + AI Status */}
              <div className="flex items-center gap-3 ml-auto">
                {/* Language Selector Dropdown */}
                <div className="relative">
                  <select
                    value={language || 'javascript'}
                    onChange={handleLanguageChange}
                    className="appearance-none bg-white text-[#1A3C2B] font-mono text-xs font-bold border border-[#3A3A38]/30 px-3 py-1 pr-7 outline-none focus:border-[#1A3C2B] cursor-pointer rounded-none"
                    style={{ borderRadius: 0 }}
                  >
                    {languageOptions.map(([val, label]) => (
                      <option key={val} value={val} style={{ background: '#FFFFFF', color: '#1A3C2B' }}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1A3C2B] text-[10px] pointer-events-none font-bold">
                    ▼
                  </span>
                </div>

                {/* AI Status Indicator — dynamic based on actual state */}
                <div
                  className="flex items-center gap-2 px-2.5 py-1 border"
                  style={{
                    borderColor: `${aiStatusColor}4D`,
                    backgroundColor: `${aiStatusColor}1A`,
                  }}
                >
                  <span
                    className={`w-2 h-2 rounded-none flex-shrink-0 ${aiStatus === 'ANALYZING' ? 'status-pulse' : ''}`}
                    style={{ backgroundColor: aiStatusColor }}
                  />
                  <span
                    className="font-mono text-2xs font-bold tracking-widest"
                    style={{ color: aiStatusColor }}
                  >
                    AI {aiStatus}
                  </span>
                </div>
              </div>
            </div>

            {/* Code Editor Body */}
            <div className="flex-1 relative min-h-[450px]">
              <div className="absolute inset-0">
                <Editor
                  code={code}
                  setCode={handleEditorCodeChange}
                  language={effectiveLanguage}
                  bugs={review?.findings || review?.bugs || []}
                />
              </div>
            </div>
          </div>

          {/* Analyze Code Button */}
          <button
            onClick={handleReviewClick}
            disabled={loading || !code || code.trim().length < 10}
            className={`w-full py-4 ${
              isStale ? 'bg-[#A36A00] hover:bg-[#825500]' : 'bg-[#1A3C2B] hover:bg-[#2A5C40]'
            } disabled:bg-[#1A3C2B]/50 disabled:cursor-not-allowed text-[#F7F7F5] font-mono text-xs font-bold tracking-widest uppercase transition-colors duration-150 flex items-center justify-center gap-2.5 border border-[#1A3C2B]`}
          >
            {loading ? (
              <>
                <motion.span
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                  className="inline-block w-3.5 h-3.5 border border-[#F7F7F5]/40 border-t-[#F7F7F5]"
                  style={{ borderRadius: '50%' }}
                />
                <span>ANALYZING SOURCE CODE...</span>
              </>
            ) : isStale ? (
              <span>⚠️ CODE CHANGED — RUN ANALYSIS →</span>
            ) : (
              <span>⚡ ANALYZE CODE →</span>
            )}
          </button>
        </div>

        {/* ─── RIGHT PANEL: AI ANALYSIS ─── */}
        <div className="flex flex-col h-full space-y-3">
          {/* Section Header */}
          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-xs font-bold tracking-widest text-[#1A3C2B]">
              02 / AI ANALYSIS
            </span>
            <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
              SYSTEM REVIEW
            </span>
          </div>

          {/* AI Results Panel Body */}
          <div className="flex-1 border border-[#3A3A38]/20 bg-white overflow-hidden min-h-[550px] relative">
            <ReviewPanel
              review={review}
              loading={loading}
              error={error}
            requestState={reportIsStale ? 'outdated' : requestState}
            onCancelReview={() => cancelReview('cancelled')}
            isStale={reportIsStale}
              selectedLanguage={effectiveLanguage}
              onApplyFix={handleApplyFix}
              onApplyAllFixes={handleApplyAllFixes}
              onUndo={handleUndo}
              canUndo={canUndo}
              lastFixValidation={lastFixValidation}
              onReAnalyze={handleReviewClick}
              onRetry={handleRetry}
            />
          </div>
        </div>

      </div>

      {/* Technical Minimalist Footer */}
      <footer className="pt-4 border-t border-[#3A3A38]/15 flex flex-col sm:flex-row justify-between items-center gap-2">
        <span className="font-mono text-2xs tracking-widest text-[#5A5A57]">
          © 2026 DEBUGIFY ECOSYSTEM • TECHNICAL AI ANALYSIS ENGINE
        </span>
        <button
          onClick={onBackToLanding}
          className="font-mono text-2xs tracking-widest text-[#5A5A57] hover:text-[#1A3C2B] transition-colors duration-150"
        >
          ← BACK TO LANDING PAGE
        </button>
      </footer>
    </div>
  );
};

export default ReviewPage;

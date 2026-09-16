import React from 'react';
import { motion } from 'framer-motion';
import Editor from '../components/Editor';
import ReviewPanel from '../components/ReviewPanel';
import { useCodeReview } from '../hooks/useCodeReview';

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
  const { review, loading, error, submitReview } = useCodeReview();
  const [lastAnalyzedCode, setLastAnalyzedCode] = React.useState(null);
  const [lastAnalyzedLanguage, setLastAnalyzedLanguage] = React.useState(null);

  const handleLanguageChange = (e) => {
    setLanguage(e.target.value);
  };

  // Resolve the effective language (auto-detect if set to "auto")
  const effectiveLanguage = language === 'auto' ? detectLanguageFromCode(code) : language;

  // Derived boolean: ONLY true if a previous successful analysis exists AND current code or language differs
  const isStale = Boolean(
    lastAnalyzedCode !== null &&
    (code !== lastAnalyzedCode || effectiveLanguage !== lastAnalyzedLanguage)
  );

  const handleReviewClick = async () => {
    if (code && code.trim().length >= 10) {
      const codeSnapshot = code;
      const langSnapshot = effectiveLanguage;
      const reqId = typeof crypto !== 'undefined' && crypto.randomUUID 
        ? crypto.randomUUID() 
        : Math.random().toString(36).substring(2);

      const result = await submitReview(codeSnapshot, langSnapshot, reqId);
      if (result) {
        setLastAnalyzedCode(codeSnapshot);
        setLastAnalyzedLanguage(langSnapshot);
      }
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

  const handleApplyFix = (finding) => {
    if (!finding) return false;

    let searchText = finding.searchText || finding.patch?.searchText;
    let replaceText = finding.replaceText ?? finding.patch?.replaceText ?? finding.fix;
    let line = finding.line;
    let originalLine = finding.originalLine;
    let fixedLine = finding.fixedLine || finding.fix;

    if (typeof finding === 'string') {
      searchText = finding;
      replaceText = finding;
    }

    const currentLines = (code || '').split('\n');
    if (currentLines.length === 0) return false;

    let targetIdx = typeof line === 'number' && line > 0 && line - 1 < currentLines.length ? line - 1 : -1;
    let canApply = false;

    if (targetIdx !== -1) {
      const targetLine = currentLines[targetIdx];
      if (searchText && targetLine.includes(searchText)) {
        canApply = true;
      } else if (originalLine && targetLine.trim() === originalLine.trim()) {
        canApply = true;
      } else if (fixedLine && targetLine.trim() !== fixedLine.trim()) {
        canApply = true;
      }
    }

    if (!canApply && searchText && code && code.includes(searchText)) {
      canApply = true;
    }

    if (!canApply) {
      return false;
    }

    // Execute safe functional setCode update
    setCode((currentCode) => {
      if (!currentCode) return currentCode;
      const lines = currentCode.split('\n');

      if (targetIdx !== -1 && targetIdx < lines.length) {
        const targetLine = lines[targetIdx];
        if (searchText && targetLine.includes(searchText)) {
          lines[targetIdx] = targetLine.replace(searchText, replaceText);
          return lines.join('\n');
        }
        if (originalLine && fixedLine && targetLine.trim() === originalLine.trim()) {
          const indent = targetLine.match(/^\s*/)?.[0] || '';
          lines[targetIdx] = indent + fixedLine.trim();
          return lines.join('\n');
        }
        if (fixedLine && targetLine.trim() !== fixedLine.trim()) {
          const indent = targetLine.match(/^\s*/)?.[0] || '';
          lines[targetIdx] = indent + fixedLine.trim();
          return lines.join('\n');
        }
      }

      if (searchText && currentCode.includes(searchText)) {
        return currentCode.replace(searchText, replaceText);
      }

      return currentCode;
    });

    return true;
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
                  setCode={setCode}
                  language={effectiveLanguage}
                  bugs={review?.bugs || []}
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
              isStale={isStale}
              selectedLanguage={effectiveLanguage}
              onApplyFix={handleApplyFix}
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

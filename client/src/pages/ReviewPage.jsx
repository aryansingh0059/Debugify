import React from 'react';
import { motion } from 'framer-motion';
import Editor from '../components/Editor';
import ReviewPanel from '../components/ReviewPanel';
import { useCodeReview } from '../hooks/useCodeReview';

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
  const [lastAnalyzedCode, setLastAnalyzedCode] = React.useState('');
  const [lastAnalyzedLanguage, setLastAnalyzedLanguage] = React.useState('');
  const isManualLanguageSelectionRef = React.useRef(false);

  // Automatic language detection from code signature (unless manually overridden by user)
  React.useEffect(() => {
    if (!code || isManualLanguageSelectionRef.current) return;

    if (/#include|using namespace|std::|vector</i.test(code)) {
      if (language !== 'cpp') setLanguage('cpp');
    } else if (/def\s+\w+\(|import\s+\w+|print\(/i.test(code)) {
      if (language !== 'python') setLanguage('python');
    } else if (/public class\s+\w+|System\.out\.println/i.test(code)) {
      if (language !== 'java') setLanguage('java');
    } else if (/interface\s+\w+|type\s+\w+\s*=/i.test(code)) {
      if (language !== 'typescript') setLanguage('typescript');
    } else if (/const\s+\w+|let\s+\w+|function\s+\w+|console\.log/i.test(code)) {
      if (language !== 'javascript') setLanguage('javascript');
    }
  }, [code]);

  const handleLanguageChange = (e) => {
    isManualLanguageSelectionRef.current = true;
    setLanguage(e.target.value);
  };

  const isStale = Boolean(
    review && (code !== lastAnalyzedCode || language !== lastAnalyzedLanguage)
  );

  const handleReviewClick = () => {
    if (code && code.trim().length >= 10) {
      setLastAnalyzedCode(code);
      setLastAnalyzedLanguage(language);
      const reqId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
      submitReview(code, language, reqId);
    }
  };

  const languageOptions = [
    ['javascript', 'JavaScript'],
    ['typescript', 'TypeScript'],
    ['python', 'Python'],
    ['java', 'Java'],
    ['cpp', 'C++'],
    ['c', 'C'],
    ['react', 'React JSX'],
    ['nodejs', 'Node.js'],
    ['go', 'Go'],
    ['rust', 'Rust'],
    ['php', 'PHP'],
    ['html', 'HTML'],
    ['css', 'CSS'],
    ['sql', 'SQL'],
    ['bash', 'Bash'],
  ];

  const handleApplyFix = (finding) => {
    if (!finding) return false;

    let searchText = finding.searchText || finding.patch?.searchText;
    let replaceText = finding.replaceText ?? finding.patch?.replaceText ?? finding.fix;
    let line = finding.line;
    let originalLine = finding.originalLine;
    let fixedLine = finding.fixedLine;

    if (typeof finding === 'string') {
      searchText = finding;
      replaceText = finding;
    }

    // Check if the fix can be applied to current code
    const lines = (code || '').split('\n');
    let canApply = false;

    if (typeof line === 'number' && line > 0 && line - 1 < lines.length) {
      const targetLine = lines[line - 1];
      if (searchText && targetLine.includes(searchText)) {
        canApply = true;
      } else if (originalLine && fixedLine && targetLine.trim() === originalLine.trim()) {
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

      const currentLines = currentCode.split('\n');
      if (typeof line === 'number' && line > 0 && line - 1 < currentLines.length) {
        const lineIdx = line - 1;
        const targetLine = currentLines[lineIdx];

        if (searchText && targetLine.includes(searchText)) {
          currentLines[lineIdx] = targetLine.replace(searchText, replaceText);
          return currentLines.join('\n');
        }

        if (originalLine && fixedLine && targetLine.trim() === originalLine.trim()) {
          currentLines[lineIdx] = fixedLine;
          return currentLines.join('\n');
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
                    main.js
                  </span>
                </div>
              </div>

              {/* Right Side: Language Selector Dropdown + AI Online Status */}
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

                {/* AI Online Status Indicator */}
                <div className="flex items-center gap-2 px-2.5 py-1 border border-[#247A52]/30 bg-[#247A52]/10">
                  <span className="w-2 h-2 bg-[#247A52] rounded-none status-pulse flex-shrink-0" />
                  <span className="font-mono text-2xs font-bold tracking-widest text-[#247A52]">
                    AI ONLINE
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
                  language={language}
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
              selectedLanguage={language}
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

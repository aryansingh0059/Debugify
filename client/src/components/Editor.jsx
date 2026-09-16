import React, { useRef, useEffect } from "react";
import Editor from "@monaco-editor/react";

/**
 * Technical Minimalist Code Editor Component.
 * Embedded Monaco Editor with bug line markers and dark editor theme.
 */
const CodeEditor = ({ code, setCode, language, bugs = [] }) => {
  const editorRef = useRef(null);
  const monacoRef = useRef(null);

  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
  };

  useEffect(() => {
    if (editorRef.current && monacoRef.current) {
      const model = editorRef.current.getModel();
      if (!model) return;

      const markers = bugs
        .filter(bug => bug.line && !isNaN(bug.line))
        .map((bug) => ({
          startLineNumber: Number(bug.line),
          startColumn: 1,
          endLineNumber: Number(bug.line),
          endColumn: 1000,
          message: bug.description || bug.issue || "Bug detected",
          severity: monacoRef.current.MarkerSeverity.Error,
        }));

      monacoRef.current.editor.setModelMarkers(model, "owner", markers);
    }
  }, [bugs, code]);

  const handleEditorChange = (value) => {
    setCode(value || "");
  };

  const defaultPlaceholder = `// Paste your code here...
// Debugify will analyze bugs, security,
// performance, and code quality.`;

  return (
    <div className="h-full w-full bg-[#161A18] relative">
      <Editor
        height="100%"
        language={language || "javascript"}
        theme="vs-dark"
        value={code || defaultPlaceholder}
        onChange={handleEditorChange}
        onMount={handleEditorDidMount}
        options={{
          fontSize: 13,
          minimap: { enabled: false },
          wordWrap: "on",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 16, bottom: 16 },
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontLigatures: true,
          cursorSmoothCaretAnimation: "on",
          smoothScrolling: true,
          renderLineHighlight: "all",
          lineNumbers: "on",
          lineDecorationsWidth: 10,
          scrollbar: {
            vertical: "visible",
            horizontal: "auto",
            verticalScrollbarSize: 8,
            horizontalScrollbarSize: 8,
            alwaysConsumeMouseWheel: true,
          },
        }}
      />
    </div>
  );
};

export default CodeEditor;

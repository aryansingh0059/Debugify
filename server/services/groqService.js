import Groq from "groq-sdk";
import dotenv from "dotenv";

dotenv.config();

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY || "dummy_key",
});

// ─── Configurable Models ─────────────────────────────────────────────────────
const PRIMARY_MODEL = process.env.GROQ_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct";
const FALLBACK_MODEL = process.env.GROQ_FALLBACK_MODEL || "llama-3.1-8b-instant";

/**
 * Format programming language names cleanly (e.g. cpp -> C++, js -> JavaScript)
 */
const formatLanguageName = (lang) => {
  if (!lang) return "JavaScript";
  const l = lang.toLowerCase();
  if (l === "javascript" || l === "js") return "JavaScript";
  if (l === "typescript" || l === "ts") return "TypeScript";
  if (l === "python" || l === "py") return "Python";
  if (l === "java") return "Java";
  if (l === "cpp" || l === "c++") return "C++";
  if (l === "c") return "C";
  if (l === "react" || l === "jsx") return "React JSX";
  if (l === "nodejs" || l === "node") return "Node.js";
  if (l === "go" || l === "golang") return "Go";
  if (l === "rust") return "Rust";
  if (l === "php") return "PHP";
  if (l === "html") return "HTML";
  if (l === "css") return "CSS";
  if (l === "sql") return "SQL";
  if (l === "bash" || l === "sh") return "Bash";
  return lang.charAt(0).toUpperCase() + lang.slice(1);
};

/**
 * Dynamic Code-Aware Static Inspection Engine (Fallback & Local Verification)
 * Provides language-specific analysis when the AI model is unavailable.
 */
const generateDynamicAnalysis = (code, selectedLanguage) => {
  const formattedLang = formatLanguageName(selectedLanguage);
  const langKey = selectedLanguage ? selectedLanguage.toLowerCase() : "javascript";
  const codeLines = code.split("\n");

  const bugs = [];
  const suggestions = [];

  // ─── C / C++ SPECIFIC ANALYSIS ─────────────────────────────────────────────
  if (langKey === "cpp" || langKey === "c" || (langKey !== "java" && /#include\s*<(iostream|vector|string|stdio|stdlib)/.test(code))) {
    const outOfBoundsMatch = code.match(/for\s*\(\s*int\s+(\w+)\s*=\s*0\s*;\s*\1\s*<=\s*(\w+)\.(size|length)\(\)\s*;/);
    if (outOfBoundsMatch) {
      const iteratorVar = outOfBoundsMatch[1];
      const containerVar = outOfBoundsMatch[2];
      const method = outOfBoundsMatch[3];
      const search = `${iteratorVar} <= ${containerVar}.${method}()`;
      const replace = `${iteratorVar} < ${containerVar}.${method}()`;

      let detectedLine = 1;
      for (let i = 0; i < codeLines.length; i++) {
        if (codeLines[i].includes(search)) { detectedLine = i + 1; break; }
      }
      const origLineText = codeLines[detectedLine - 1] || "";
      const fixedLineText = origLineText.replace(search, replace);

      bugs.push({
        id: "bug-out-of-bounds", severity: "HIGH", line: detectedLine,
        description: `Potential out-of-bounds access. The condition ${search} allows ${iteratorVar} to equal ${containerVar}.${method}(), accessing memory beyond valid range.`,
        searchText: search, replaceText: replace, originalLine: origLineText, fixedLine: fixedLineText,
        patch: { searchText: search, replaceText: replace }, fix: replace,
      });
    }

    const passByValueMatch = code.match(/(vector<[^>]+>|string|std::vector<[^>]+>)\s+([a-zA-Z_]\w*)(?!\s*&)/);
    if (passByValueMatch) {
      const type = passByValueMatch[1];
      const paramName = passByValueMatch[2];
      const funcMatch = code.match(/([a-zA-Z_]\w*)\s*\([^)]*(?:vector|string)/);
      const funcName = funcMatch ? `${funcMatch[1]}()` : "function()";
      const search = `${type} ${paramName}`;
      const replace = `const ${type}& ${paramName}`;

      let detectedLine = 1;
      for (let i = 0; i < codeLines.length; i++) {
        if (codeLines[i].includes(search)) { detectedLine = i + 1; break; }
      }
      const origLineText = codeLines[detectedLine - 1] || "";
      const fixedLineText = origLineText.replace(search, replace);

      suggestions.push({
        id: "opt-pass-by-ref", severity: "OPTIMIZATION", line: detectedLine, impact: funcName,
        description: `Passing ${type} by value creates an unnecessary copy of the entire container on every call to ${funcName}.`,
        recommendation: `Pass using const reference (${replace}) to avoid unnecessary memory copying.`,
        searchText: search, replaceText: replace, originalLine: origLineText, fixedLine: fixedLineText,
        patch: { searchText: search, replaceText: replace }, fix: replace,
      });
    }

    const healthScore = bugs.length > 0 ? 75 : suggestions.length > 0 ? 90 : 100;
    return {
      detectedLanguage: langKey === "c" ? "C" : "C++", selectedLanguage: formattedLang,
      languageMismatch: false, healthScore,
      timeComplexity: "O(N)", timeComplexityExplanation: "The function performs a linear search through the container.",
      spaceComplexity: passByValueMatch ? "O(N)" : "O(1)",
      spaceComplexityExplanation: passByValueMatch ? "Auxiliary space from copying the container by value." : "Constant auxiliary space.",
      bugs, suggestions,
    };
  }

  // ─── JAVA SPECIFIC ANALYSIS ────────────────────────────────────────────────
  if (langKey === "java" || /public\s+class\s+\w+|import\s+java\.|System\.out\.println/i.test(code)) {
    const outOfBoundsMatch = code.match(/for\s*\(\s*int\s+(\w+)\s*=\s*0\s*;\s*\1\s*<=\s*(\w+)\.(size|length)\(\)\s*;/);
    if (outOfBoundsMatch) {
      const iteratorVar = outOfBoundsMatch[1];
      const containerVar = outOfBoundsMatch[2];
      const method = outOfBoundsMatch[3];
      const search = `${iteratorVar} <= ${containerVar}.${method}()`;
      const replace = `${iteratorVar} < ${containerVar}.${method}()`;

      let detectedLine = 1;
      for (let i = 0; i < codeLines.length; i++) {
        if (codeLines[i].includes(search)) { detectedLine = i + 1; break; }
      }
      const origLineText = codeLines[detectedLine - 1] || "";
      const fixedLineText = origLineText.replace(search, replace);

      bugs.push({
        id: "bug-out-of-bounds", severity: "HIGH", line: detectedLine,
        description: `IndexOutOfBoundsException risk. The condition ${search} allows ${iteratorVar} to reach an invalid index when accessing the collection.`,
        searchText: search, replaceText: replace, originalLine: origLineText, fixedLine: fixedLineText,
        patch: { searchText: search, replaceText: replace }, fix: replace,
      });
    }

    // Detect null return without Optional
    if (/return\s+null\s*;/.test(code)) {
      const funcMatch = code.match(/(?:public|private|protected)\s+(?:static\s+)?(\w+)\s+(\w+)\s*\(/);
      const funcName = funcMatch ? `${funcMatch[2]}()` : "method()";
      suggestions.push({
        id: "opt-java-null", severity: "OPTIMIZATION", line: 1, impact: funcName,
        description: `${funcName} returns null, which can cause NullPointerException in callers.`,
        recommendation: `Consider returning Optional<${funcMatch ? funcMatch[1] : "T"}> instead of null to make the absence of a value explicit and type-safe.`,
        searchText: "", replaceText: "", patch: { searchText: "", replaceText: "" }, fix: "",
      });
    }

    const healthScore = bugs.length > 0 ? 75 : suggestions.length > 0 ? 90 : 100;
    return {
      detectedLanguage: "Java", selectedLanguage: formattedLang, languageMismatch: formattedLang !== "Java",
      healthScore,
      timeComplexity: "O(N)", timeComplexityExplanation: "Linear iteration through the collection.",
      spaceComplexity: "O(1)", spaceComplexityExplanation: "Constant auxiliary space beyond input.",
      bugs, suggestions,
    };
  }

  // ─── SQL SPECIFIC ANALYSIS ─────────────────────────────────────────────────
  if (langKey === "sql" || /\b(SELECT|INSERT\s+INTO|CREATE\s+TABLE|ALTER\s+TABLE|UPDATE\s+\w+\s+SET)\b/i.test(code)) {
    // Check for column mismatch: columns used in SELECT vs columns defined in CREATE TABLE
    const createMatch = code.match(/CREATE\s+TABLE\s+(\w+)\s*\(([\s\S]*?)\)/i);
    const selectMatch = code.match(/SELECT\s+([\s\S]*?)\s+FROM\s+(\w+)/i);
    if (createMatch && selectMatch) {
      const tableName = createMatch[1];
      const columnDefs = createMatch[2];
      const definedColumns = columnDefs.split(",").map(c => c.trim().split(/\s+/)[0].toLowerCase());
      const selectTable = selectMatch[2].toLowerCase();
      if (selectTable === tableName.toLowerCase()) {
        const selectedCols = selectMatch[1].split(",").map(c => c.trim().toLowerCase());
        for (const col of selectedCols) {
          if (col !== "*" && !definedColumns.includes(col)) {
            let detectedLine = 1;
            for (let i = 0; i < codeLines.length; i++) {
              if (codeLines[i].toLowerCase().includes(col)) { detectedLine = i + 1; break; }
            }
            bugs.push({
              id: `bug-unknown-column-${col}`, severity: "HIGH", line: detectedLine,
              description: `Column '${col}' does not exist in table '${tableName}'. Defined columns: ${definedColumns.join(", ")}.`,
              searchText: col, replaceText: "", originalLine: codeLines[detectedLine - 1] || "", fixedLine: "",
              patch: { searchText: col, replaceText: "" }, fix: "",
            });
          }
        }
      }
    }

    // Missing WHERE on UPDATE/DELETE
    if (/\b(UPDATE\s+\w+\s+SET|DELETE\s+FROM\s+\w+)\b/i.test(code) && !/\bWHERE\b/i.test(code)) {
      suggestions.push({
        id: "opt-sql-where", severity: "WARNING", line: 1, impact: "UPDATE/DELETE statement",
        description: "UPDATE or DELETE statement without a WHERE clause will affect all rows in the table.",
        recommendation: "Add a WHERE clause to limit the scope of the modification.",
        searchText: "", replaceText: "", patch: { searchText: "", replaceText: "" }, fix: "",
      });
    }

    const healthScore = bugs.length > 0 ? 70 : suggestions.length > 0 ? 85 : 100;
    return {
      detectedLanguage: "SQL", selectedLanguage: formattedLang, languageMismatch: formattedLang !== "SQL",
      healthScore,
      timeComplexity: "Depends on query plan",
      timeComplexityExplanation: "SQL query performance depends on table size, indexes, joins, grouping, and the database execution plan.",
      spaceComplexity: "Depends on result set",
      spaceComplexityExplanation: "Memory usage scales with the size of the result set and any temporary tables created during execution.",
      bugs, suggestions,
    };
  }

  // ─── PYTHON SPECIFIC ANALYSIS ──────────────────────────────────────────────
  if (langKey === "python" || /\bdef\s+\w+\s*\(|^\s*import\s+\w+|^\s*from\s+\w+\s+import/m.test(code)) {
    const nestedLoops = /for\s+\w+\s+in\s+[\s\S]*?:\s*\n\s+for\s+\w+\s+in\s+/m.test(code);
    if (nestedLoops) {
      let detectedLine = 1;
      for (let i = 0; i < codeLines.length; i++) {
        if (/^\s*for\s+\w+\s+in/.test(codeLines[i])) { detectedLine = i + 1; break; }
      }
      suggestions.push({
        id: "opt-python-nested", severity: "OPTIMIZATION", line: detectedLine, impact: "nested loop",
        description: "Nested loops may result in O(N²) complexity. Consider using a dictionary or set for faster lookups.",
        recommendation: "Pre-build a lookup dictionary (e.g., {item.key: item for item in collection}) for O(1) lookups inside the inner loop.",
        searchText: "", replaceText: "", patch: { searchText: "", replaceText: "" }, fix: "",
      });
    }

    const healthScore = bugs.length > 0 ? 75 : suggestions.length > 0 ? 90 : 100;
    return {
      detectedLanguage: "Python", selectedLanguage: formattedLang, languageMismatch: formattedLang !== "Python",
      healthScore,
      timeComplexity: nestedLoops ? "O(N²)" : "O(N)",
      timeComplexityExplanation: nestedLoops ? "Nested iteration results in quadratic complexity." : "Linear complexity from single-pass iteration.",
      spaceComplexity: "O(1)", spaceComplexityExplanation: "Constant auxiliary space beyond input.",
      bugs, suggestions,
    };
  }

  // ─── JAVASCRIPT / TYPESCRIPT SPECIFIC ANALYSIS ─────────────────────────────
  if (langKey === "javascript" || langKey === "typescript" || langKey === "react" || langKey === "nodejs") {
    const hasNestedLoops = /for\s*\(.*for\s*\(|while\s*\(.*while\s*\(|\.forEach\(.*\.find\(|\.map\(.*\.filter\(/s.test(code);

    if (hasNestedLoops) {
      let detectedLine = 1;
      for (let i = 0; i < codeLines.length; i++) {
        if (/for\s*\(|\.forEach\(|\.map\(/.test(codeLines[i])) { detectedLine = i + 1; break; }
      }
      suggestions.push({
        id: "opt-js-nested", severity: "OPTIMIZATION", line: detectedLine, impact: "nested iteration",
        description: "Nested array iteration may result in O(N×M) complexity. Consider pre-indexing data for faster lookups.",
        recommendation: "Build a Map or object index before the outer loop to replace inner array searches with O(1) lookups.",
        searchText: "", replaceText: "", patch: { searchText: "", replaceText: "" }, fix: "",
      });
    }

    const healthScore = bugs.length > 0 ? 75 : suggestions.length > 0 ? 90 : 100;
    return {
      detectedLanguage: formattedLang, selectedLanguage: formattedLang, languageMismatch: false,
      healthScore,
      timeComplexity: hasNestedLoops ? "O(N × M)" : "O(N)",
      timeComplexityExplanation: hasNestedLoops
        ? "Nested iteration causes multiplicative complexity."
        : "Primary workflow scales linearly with input size.",
      spaceComplexity: "O(1)", spaceComplexityExplanation: "Constant auxiliary space.",
      bugs, suggestions,
    };
  }

  // ─── GENERIC FALLBACK ──────────────────────────────────────────────────────
  return {
    detectedLanguage: formattedLang, selectedLanguage: formattedLang, languageMismatch: false,
    healthScore: 100,
    timeComplexity: "O(N)", timeComplexityExplanation: "Linear complexity (generic estimate).",
    spaceComplexity: "O(1)", spaceComplexityExplanation: "Constant auxiliary space.",
    bugs, suggestions,
  };
};

/**
 * Ensures all items in review response have structured patch data
 */
const normalizeReviewData = (data, code) => {
  if (!data) return data;
  const lines = code ? code.split("\n") : [];

  const normalizeItem = (item, idx, defaultPrefix) => {
    const id = item.id || `${defaultPrefix}-${idx + 1}`;
    let searchText = item.searchText || item.patch?.searchText || "";
    let replaceText = item.replaceText || item.patch?.replaceText || item.fix || "";
    let line = item.line || 1;

    if (!searchText && typeof item.fix === "string" && item.fix.length > 0 && item.fix.length < 100) {
      if (item.fix.includes("<") && !item.fix.includes("<=")) {
        const potentialSearch = item.fix.replace("<", "<=");
        if (code && code.includes(potentialSearch)) {
          searchText = potentialSearch;
          replaceText = item.fix;
        }
      }
    }

    if (searchText && lines.length > 0) {
      for (let l = 0; l < lines.length; l++) {
        if (lines[l].includes(searchText)) { line = l + 1; break; }
      }
    }

    const originalLine = item.originalLine || (lines[line - 1] ? lines[line - 1] : "");
    const fixedLine = item.fixedLine || (originalLine && searchText ? originalLine.replace(searchText, replaceText) : replaceText);

    return {
      ...item, id, line, searchText, replaceText, originalLine, fixedLine,
      patch: { searchText: searchText || item.fix || "", replaceText: replaceText || item.fix || "" },
      fix: replaceText || item.fix || ""
    };
  };

  if (Array.isArray(data.bugs)) {
    data.bugs = data.bugs.map((b, i) => normalizeItem(b, i, "bug"));
  }
  if (Array.isArray(data.suggestions)) {
    data.suggestions = data.suggestions.map((s, i) => normalizeItem(s, i, "opt"));
  }
  return data;
};

/**
 * Reviews code using Groq AI with model fallback and dynamic code analysis
 */
export const reviewCode = async (code, selectedLanguage) => {
  const formattedLang = formatLanguageName(selectedLanguage);

  const prompt = `You are Debugify, an expert code review and debugging engine.

Analyze the following source code.

Programming language: ${formattedLang}
Internal language key: ${selectedLanguage}

IMPORTANT: Analyze the code ONLY as ${formattedLang}. Do not assume another language.

Return ONLY a valid JSON object with this exact schema:
{
  "detectedLanguage": "${formattedLang}",
  "selectedLanguage": "${formattedLang}",
  "languageMismatch": false,
  "healthScore": 75,
  "timeComplexity": "O(N)",
  "timeComplexityExplanation": "Brief explanation of time complexity.",
  "spaceComplexity": "O(1)",
  "spaceComplexityExplanation": "Brief explanation of space complexity.",
  "bugs": [
    {
      "id": "bug-1",
      "severity": "HIGH",
      "description": "Description of the bug.",
      "line": 6,
      "searchText": "exact text to find in source",
      "replaceText": "exact replacement text",
      "fix": "the fix snippet"
    }
  ],
  "suggestions": [
    {
      "id": "opt-1",
      "severity": "OPTIMIZATION",
      "description": "Description of the optimization.",
      "line": 5,
      "impact": "functionName()",
      "recommendation": "What to do.",
      "searchText": "text to find",
      "replaceText": "replacement text",
      "fix": "the fix snippet"
    }
  ]
}

RULES:
1. Detect actual programming language. If it differs from "${formattedLang}", set "languageMismatch": true.
2. Calculate exact Big-O time and space complexity with clear ${formattedLang}-specific explanations.
3. For SQL: complexity depends on query plan, indexes, joins — do not use generic O(N) unless appropriate.
4. Detect real bugs: out-of-bounds, null safety, type errors, undefined columns, memory issues.
5. Provide searchText and replaceText for each bug/suggestion so fixes can be applied to the editor.
6. healthScore: Start at 100. Deduct 40 for CRITICAL, 25 for HIGH, 15 for MEDIUM, 5 for WARNING. Minimum 0.
7. Only include suggestions that are genuinely relevant to this specific code. Do not invent recommendations.

Source code:
\`\`\`${selectedLanguage}
${code}
\`\`\``;

  try {
    const models = [PRIMARY_MODEL, FALLBACK_MODEL];
    let content = null;
    let lastError = null;

    for (const model of models) {
      try {
        console.log(`[Groq] Trying model: ${model}`);
        const chatCompletion = await groq.chat.completions.create({
          messages: [{ role: "user", content: prompt }],
          model,
          max_tokens: 1536,
          response_format: { type: "json_object" },
        });

        content = chatCompletion.choices[0]?.message?.content;
        if (content) {
          console.log(`[Groq] Success with model: ${model}`);
          break;
        }
      } catch (err) {
        lastError = err;
        console.warn(`[Groq Model Warning] ${model} failed:`, err.message);
      }
    }

    if (!content) {
      console.warn("[Groq] All models failed. Using local fallback analysis engine.");
      return normalizeReviewData(generateDynamicAnalysis(code, selectedLanguage), code);
    }

    const parsed = JSON.parse(content);
    // Ensure the language fields are correctly set
    parsed.detectedLanguage = formatLanguageName(parsed.detectedLanguage || selectedLanguage);
    parsed.selectedLanguage = formattedLang;
    // Ensure arrays exist
    if (!Array.isArray(parsed.bugs)) parsed.bugs = [];
    if (!Array.isArray(parsed.suggestions)) parsed.suggestions = [];
    return normalizeReviewData(parsed, code);
  } catch (error) {
    console.warn("[Groq Service Fallback] Using dynamic code inspection engine:", error.message);
    return normalizeReviewData(generateDynamicAnalysis(code, selectedLanguage), code);
  }
};

/**
 * Pure utility engine for applying automated fixes to source code.
 *
 * Guarantees:
 * 1. Block replacements validate inclusive ranges and exact source anchors.
 *    Missing context is manual; malformed ranges are invalid outcomes.
 * 2. Code validity: detects prose fix instructions (e.g. starts with "Remove",
 *    "Delete", "Add", "Use", or lacks code syntax) and marks them "manual fix needed".
 * 3. Bottom-to-top (descending startLine order) application to prevent index drift.
 * 4. Leading whitespace / indentation preservation across single lines and multi-line blocks.
 * 5. Overlapping conflict resolution (highest severity wins, tie-break on non-comment/non-delete).
 * 6. Filtering of destructive (comment-out only, deletion without replacement) or no-op fixes.
 */

const SEVERITY_RANK = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

/**
 * Heuristic prose detector used as a secondary safeguard after range and
 * source-anchor validation. It is not a language parser.
 */
export const isProseFix = (text) => {
  if (!text || typeof text !== "string") return true;
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;

  // Plausible atomic expressions are valid replacement content without punctuation.
  if (/^(?:[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|true|false|null|undefined|NaN|Infinity|"[^"\r\n]*"|'[^'\r\n]*'|`[^`\r\n]*`)$/i.test(trimmed)) return false;

  const hasCodeShape = /[=;{}()[\]+*/!&|]|\b(?:return|throw|const|let|var|if|for|while|class|function|def|import|export|public|private|int|void)\b|\b[A-Za-z_$][\w$]*\s*\(|\b[A-Za-z_$][\w$]*\s*\.\s*[A-Za-z_$][\w$]*\b/i.test(trimmed);
  const looksLikeInstruction = /^(?:remove|delete|add|use|replace|consider|change|ensure|avoid|please|update|modify|refactor|wrap|extract|check|don't|do not)\b/i.test(trimmed);
  if (looksLikeInstruction && !hasCodeShape) return true;
  return !hasCodeShape;
};

/**
 * Checks if a replacement string is merely commenting out code.
 */
export const isCommentOutFix = (targetBlockText, replacementText) => {
  if (!targetBlockText || !replacementText) return false;
  const trimmedTarget = targetBlockText.trim();
  // If original was already a comment, it's not a newly introduced comment-out
  if (/^(\/\/|\/\*|#|--)/.test(trimmedTarget)) {
    return false;
  }

  // If replacement only consists of comment markers
  const lines = replacementText
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length > 0 && lines.every((l) => /^(\/\/|\/\*|#|--|\*)/.test(l))) {
    return true;
  }

  return false;
};

export const computeReplacementLine = (originalLine, finding) => {
  const originalIndent = (originalLine || "").match(/^(\s*)/)?.[1] || "";
  let raw = (typeof finding === "string" ? finding : (finding?.fixedCode || finding?.fixedLine || finding?.replaceText || finding?.fix || ""));
  if (!raw.startsWith(originalIndent)) {
    return originalIndent + raw.trimStart();
  }
  return raw;
};

/**
 * Resolves replacement string for a finding against a target block range,
 * preserving the target block's leading indentation.
 */
export const computeReplacementBlock = (lines, startLine, endLine, finding) => {
  const targetLines = lines.slice(startLine - 1, endLine);
  const originalIndent = targetLines[0]?.match(/^(\s*)/)?.[1] || "";

  let rawReplacement = "";

  const searchText = finding.searchText || finding.patch?.searchText;
  const replaceText = finding.replaceText ?? finding.patch?.replaceText;
  const fixedCode = finding.fixedCode || finding.fixedLine;

  if (searchText && typeof searchText === "string") {
    const targetBlock = targetLines.join("\n");
    const first = targetBlock.indexOf(searchText);
    const second = first < 0 ? -1 : targetBlock.indexOf(searchText, first + searchText.length);
    if (first >= 0 && second < 0) {
      const repl = replaceText !== undefined ? replaceText : fixedCode || finding.fix || "";
      rawReplacement = `${targetBlock.slice(0, first)}${repl}${targetBlock.slice(first + searchText.length)}`;
    }
  } else if (fixedCode) {
    rawReplacement = fixedCode;
  } else if (replaceText !== undefined) {
    rawReplacement = replaceText;
  } else if (typeof finding.fix === "string") {
    rawReplacement = finding.fix;
  } else {
    rawReplacement = "";
  }

  // Check if raw replacement has leading whitespace on its first line
  const repLines = rawReplacement.split("\n");
  const firstLineIndent = repLines[0]?.match(/^(\s*)/)?.[1] || "";

  if (firstLineIndent.length === 0 && originalIndent.length > 0) {
    // Prepend the original leading indentation across non-empty lines
    return repLines
      .map((line) => {
        if (line.trim().length === 0) return line;
        return originalIndent + line;
      })
      .join("\n");
  }

  return rawReplacement;
};

const normalizeLineEndings = (text) => String(text).replace(/\r\n|\r|\n/g, "\n");
const normalizeIndentation = (text) => normalizeLineEndings(text)
  .split("\n")
  .map((line) => line.replace(/^[\t ]+/, ""))
  .join("\n");
const canIgnoreAnchorIndent = (language, source) => {
  const selected = String(language || "").toLowerCase();
  if (!["java", "javascript", "js", "typescript", "ts", "tsx", "jsx", "react", "nodejs", "c", "cpp", "c++"].includes(selected)) return false;
  // Do not normalize indentation when multiline literal contents can make it
  // observable (Java text blocks, JS templates, C++ raw strings, C continuations).
  if (selected === "java" && source.includes('"""')) return false;
  if (["javascript", "js", "typescript", "ts", "tsx", "jsx", "react", "nodejs"].includes(selected) && source.includes("`")) return false;
  if (["cpp", "c++"].includes(selected) && /R"[^\n]*\(/.test(source)) return false;
  if (selected === "c" && /\\\r?\n/.test(source)) return false;
  if (["tsx", "jsx", "react"].includes(selected) && /<\/?[A-Za-z][^>]*>/.test(source)) return false;
  return true;
};

const findLineSequence = (sourceLines, anchor, ignoreIndentation = false) => {
  const anchorLines = normalizeLineEndings(anchor).split("\n");
  const expected = anchorLines.map((line) => ignoreIndentation ? line.replace(/^[\t ]+/, "") : line);
  const matches = [];
  for (let start = 0; start <= sourceLines.length - anchorLines.length; start += 1) {
    const actual = sourceLines.slice(start, start + anchorLines.length);
    const normalized = actual.map((line) => ignoreIndentation ? line.replace(/^[\t ]+/, "") : line);
    if (normalized.every((line, index) => line === expected[index])) matches.push(start);
  }
  return matches;
};

const findTextOccurrences = (sourceLines, anchor) => {
  const source = sourceLines.join("\n");
  const needle = normalizeLineEndings(anchor);
  const matches = [];
  let from = 0;
  while (needle && from <= source.length) {
    const index = source.indexOf(needle, from);
    if (index < 0) break;
    const line = source.slice(0, index).split("\n").length;
    const endLine = line + needle.split("\n").length - 1;
    matches.push({ index, startLine: line, endLine });
    from = index + Math.max(needle.length, 1);
  }
  return matches;
};

const stableFindingId = (finding, index, startLine, endLine) =>
  typeof finding?.id === "string" && finding.id.trim()
    ? finding.id
    : `finding-${finding?.line ?? startLine ?? "unknown"}-${startLine ?? "unknown"}-${endLine ?? "unknown"}-${index + 1}`;

/**
 * Applies a list of findings to editor code text safely.
 *
 * @param {string} editorText - Current source code in editor
 * @param {Array} findings - Array of finding objects
 * @returns {{ newCode: string, applied: Array, skipped: Array }}
 */
export const applyFixes = (editorText, findings = [], options = {}) => {
  if (typeof editorText !== "string") {
    return { newCode: "", applied: [], skipped: [], outcomes: { applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] } };
  }
  if (!Array.isArray(findings) || findings.length === 0) {
    return { newCode: editorText, applied: [], skipped: [], outcomes: { applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] } };
  }

  const newline = editorText.match(/\r\n|\n|\r/)?.[0] || "\n";
  const lines = editorText.split(/\r\n|\n|\r/);
  const applied = [];
  const skipped = [];
  const outcomes = { applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] };
  const candidates = [];
  const record = (status, finding, index, reason, startLine, endLine, details = {}) => {
    const findingId = stableFindingId(finding, index, startLine, endLine);
    const outcome = { findingId, finding, status, reason, ...(startLine ? { startLine, endLine } : {}), ...details };
    outcomes[status].push(outcome);
    if (status !== "applied") skipped.push({ findingId, finding, status, reason, ...details });
    return outcome;
  };

  const validateRange = (finding) => {
    const hasStart = finding?.startLine !== undefined && finding?.startLine !== null;
    const hasEnd = finding?.endLine !== undefined && finding?.endLine !== null;
    if (hasStart !== hasEnd) return { reason: "Both startLine and endLine are required for a range." };
    const line = finding?.line;
    if (line !== undefined && line !== null && !Number.isInteger(line)) return { reason: "The finding line must be an integer." };
    const startLine = hasStart ? finding.startLine : line;
    const endLine = hasEnd ? finding.endLine : line;
    if (startLine !== undefined && startLine !== null && !Number.isInteger(startLine)) return { reason: "startLine must be an integer." };
    if (endLine !== undefined && endLine !== null && !Number.isInteger(endLine)) return { reason: "endLine must be an integer." };
    const hasBoundedRange = Number.isInteger(startLine) && Number.isInteger(endLine) &&
      startLine >= 1 && endLine >= startLine && endLine <= lines.length;
    const hasUsableRange = hasBoundedRange && (line == null || (line >= startLine && line <= endLine));
    return { startLine, endLine, hasUsableRange, hasBoundedRange, hasLocationHint: Number.isInteger(startLine) && Number.isInteger(endLine) };
  };

  findings.forEach((rawFinding, index) => {
    let finding = rawFinding;
    if (rawFinding?.patch) {
      const patch = rawFinding.patch;
      if (patch.status !== "ready" || typeof patch.originalCode !== "string" || typeof patch.replacementCode !== "string" ||
          !Number.isInteger(patch.startLine) || !Number.isInteger(patch.endLine) || patch.endLine < patch.startLine ||
          !patch.findingId || patch.findingId !== rawFinding.id) {
        record("invalid", rawFinding, index, "The canonical patch contract is incomplete or inconsistent.");
        return;
      }
      if (!options.reviewedSource || !options.reviewedSourceId || patch.reviewedSourceId !== options.reviewedSourceId) {
        record("invalid", rawFinding, index, "The patch does not belong to the active reviewed source snapshot.", patch.startLine, patch.endLine);
        return;
      }
      // The backend has already reconciled model hints against the exact
      // submitted source. Re-verify that anchor against both snapshots here.
      const snapshotLines = normalizeLineEndings(options.reviewedSource).split("\n");
      const snapshotMatches = findLineSequence(snapshotLines, patch.originalCode, false);
      if (snapshotMatches.length !== 1) {
        record(snapshotMatches.length > 1 ? "invalid" : "stale", rawFinding, index,
          snapshotMatches.length > 1 ? "The verified patch anchor is ambiguous in the review snapshot." : "The patch anchor is absent from the review snapshot.", patch.startLine, patch.endLine);
        return;
      }
      finding = {
        ...rawFinding,
        line: patch.startLine,
        startLine: patch.startLine,
        endLine: patch.endLine,
        originalCode: patch.originalCode,
        originalLine: patch.originalCode,
        fixedCode: patch.replacementCode,
        fixedLine: undefined,
        replaceText: undefined,
        searchText: undefined,
      };
    }
    const range = validateRange(finding);
    let { startLine, endLine } = range;
    if (finding?.isManual || finding?.manual) {
      record("manual", finding, index, "This finding requires a manual fix.", startLine, endLine);
      return;
    }
    if (range.reason) {
      record("invalid", finding, index, range.reason, startLine, endLine);
      return;
    }
    const reviewedSource = options?.reviewedSource;
    for (const field of ["fixedCode", "fixedLine", "replaceText", "searchText", "originalCode", "originalLine"]) {
      if (finding?.[field] !== undefined && finding[field] !== null && typeof finding[field] !== "string") {
        record("invalid", finding, index, `${field} must be a string.`, startLine, endLine);
        return;
      }
    }
    const searchText = finding.searchText ?? finding.patch?.searchText;
    const suppliedOriginal = typeof finding.originalCode === "string" && finding.originalCode.length
      ? finding.originalCode
      : typeof finding.originalLine === "string" ? finding.originalLine : "";
    const reviewedText = typeof reviewedSource === "string" ? normalizeLineEndings(reviewedSource) : null;
    const sourceChangedSinceReview = reviewedText !== null && reviewedText !== normalizeLineEndings(editorText);
    const reviewedLines = reviewedText === null ? null : reviewedText.split("\n");
    const allowIndentMatch = canIgnoreAnchorIndent(options?.language, editorText);
    let resolvedByAnchor = false;

    const anchorMatchesRange = (sourceLines, anchor, firstLine, lastLine, allowIndent) => {
      if (!Number.isInteger(firstLine) || !Number.isInteger(lastLine) || firstLine < 1 || lastLine < firstLine || lastLine > sourceLines.length) return false;
      const block = sourceLines.slice(firstLine - 1, lastLine).join("\n");
      if (normalizeLineEndings(block) === normalizeLineEndings(anchor)) return true;
      if (allowIndent && normalizeIndentation(block) === normalizeIndentation(anchor)) return true;
      const anchorLines = normalizeLineEndings(anchor).split("\n");
      if (anchorLines.length !== 1) return false;
      const candidates = sourceLines.slice(firstLine - 1, lastLine).filter((line) =>
        line === anchorLines[0] || (allowIndent && line.replace(/^[\t ]+/, "") === anchorLines[0].replace(/^[\t ]+/, ""))
      );
      return candidates.length === 1;
    };

    if (suppliedOriginal) {
      const currentExact = findLineSequence(lines, suppliedOriginal, false);
      const currentIndented = currentExact.length ? currentExact : (allowIndentMatch ? findLineSequence(lines, suppliedOriginal, true) : []);
      const baselineExact = reviewedLines ? findLineSequence(reviewedLines, suppliedOriginal, false) : currentExact;
      const baselineMatches = baselineExact.length ? baselineExact : (reviewedLines && allowIndentMatch ? findLineSequence(reviewedLines, suppliedOriginal, true) : currentIndented);
      const anchorLineCount = normalizeLineEndings(suppliedOriginal).split("\n").length;
      const hintMatches = range.hasBoundedRange && anchorMatchesRange(lines, suppliedOriginal, startLine, endLine, allowIndentMatch);

      if (hintMatches) {
        // An exact line/range plus exact anchor is the preferred match. If the
        // editor differs from review, also require that the same anchor exists
        // uniquely in both snapshots. A matching model line is not sufficient
        // when an edit has introduced a second identical anchor.
        const baselineHasAnchor = !reviewedLines || anchorMatchesRange(reviewedLines, suppliedOriginal, startLine, endLine, allowIndentMatch);
        const uniqueAcrossChangedSnapshots = !sourceChangedSinceReview ||
          (currentIndented.length === 1 && baselineMatches.length === 1);
        if (baselineHasAnchor && uniqueAcrossChangedSnapshots) resolvedByAnchor = true;
      }

      if (!resolvedByAnchor) {
        if (sourceChangedSinceReview && currentIndented.length === 0 && baselineMatches.length === 1) {
          const baselineStart = baselineMatches[0];
          const baselineEnd = baselineStart + anchorLineCount - 1;
          const expectedLines = [...reviewedLines];
          const alreadyAppliedReplacement = computeReplacementBlock(reviewedLines, baselineStart + 1, baselineEnd + 1, finding);
          const safeAlreadyAppliedReplacement = alreadyAppliedReplacement.trim() &&
            !isProseFix(alreadyAppliedReplacement) &&
            !isCommentOutFix(reviewedLines.slice(baselineStart, baselineEnd + 1).join("\n"), alreadyAppliedReplacement);
          if (safeAlreadyAppliedReplacement) {
            expectedLines.splice(baselineStart, anchorLineCount, ...normalizeLineEndings(alreadyAppliedReplacement).split("\n"));
          }
          if (safeAlreadyAppliedReplacement && normalizeLineEndings(expectedLines.join("\n")) === normalizeLineEndings(editorText)) {
            record("skipped", finding, index, "This fix already matches the current source; no replacement was applied.", baselineStart + 1, baselineEnd + 1, { alreadyApplied: true });
            return;
          }
        }
        if (reviewedLines && sourceChangedSinceReview && baselineMatches.length !== 1) {
          const status = baselineMatches.length > 1 ? "invalid" : "stale";
          record(status, finding, index, baselineMatches.length > 1
            ? "The source anchor is ambiguous in the reviewed snapshot."
            : "The source anchor changed since review or its patch metadata is invalid.", startLine, endLine);
          return;
        }
        if (currentIndented.length !== 1 || baselineMatches.length !== 1) {
          const ambiguous = currentIndented.length > 1 || baselineMatches.length > 1;
          record(ambiguous ? "invalid" : (sourceChangedSinceReview || !reviewedLines ? "stale" : "invalid"), finding, index,
            ambiguous ? "The source anchor occurs more than once and cannot be safely relocated."
              : sourceChangedSinceReview ? "The source anchor changed since the reviewed snapshot."
                : !reviewedLines ? "The source anchor cannot be verified against a reviewed snapshot and may be stale."
                : "The source anchor does not match the submitted source; patch metadata is invalid.", startLine, endLine);
          return;
        }
        if (reviewedLines && sourceChangedSinceReview && baselineMatches.length !== 1) {
          record("stale", finding, index, "The source anchor cannot be verified against the reviewed snapshot.", startLine, endLine);
          return;
        }
        startLine = currentIndented[0] + 1;
        endLine = startLine + anchorLineCount - 1;
        if (reviewedLines && sourceChangedSinceReview && !baselineMatches.length) {
          record("stale", finding, index, "The source anchor no longer matches the reviewed snapshot.", startLine, endLine);
          return;
        }
        resolvedByAnchor = true;
      }
    } else if (typeof searchText === "string" && searchText.length) {
      const currentOccurrences = findTextOccurrences(lines, searchText);
      const baselineOccurrences = reviewedLines ? findTextOccurrences(reviewedLines, searchText) : currentOccurrences;
      const inHint = range.hasBoundedRange
        ? (() => {
          const local = findTextOccurrences(lines.slice(startLine - 1, endLine), searchText);
          return local.length === 1 ? { startLine, endLine: startLine + normalizeLineEndings(searchText).split("\n").length - 1 } : null;
        })()
        : null;
      if (inHint && (!sourceChangedSinceReview || (baselineOccurrences.length === 1 && currentOccurrences.length === 1))) {
        resolvedByAnchor = true;
      } else {
        if (currentOccurrences.length !== 1 || baselineOccurrences.length !== 1) {
          const ambiguous = currentOccurrences.length > 1 || baselineOccurrences.length > 1;
          record(ambiguous ? "invalid" : (sourceChangedSinceReview || !reviewedLines ? "stale" : "invalid"), finding, index,
            ambiguous ? "searchText occurs more than once and cannot be safely relocated."
              : sourceChangedSinceReview ? "searchText changed since the reviewed snapshot."
                : !reviewedLines ? "searchText cannot be verified against a reviewed snapshot and may be stale."
                : "searchText does not occur in the submitted source; patch metadata is invalid.", startLine, endLine);
          return;
        }
        startLine = currentOccurrences[0].startLine;
        endLine = currentOccurrences[0].endLine;
        resolvedByAnchor = true;
      }
    } else if (!range.hasUsableRange) {
      if (range.hasLocationHint) {
        record("invalid", finding, index, `Line range ${startLine}-${endLine} is out of range/out of bounds and no source anchor can safely relocate it.`, startLine, endLine);
      } else {
        record("manual", finding, index, "No valid line range or source anchor was supplied; this requires a manual fix.", startLine, endLine);
      }
      return;
    } else if (sourceChangedSinceReview) {
      record("stale", finding, index, "The source changed since review and this fix has no exact source anchor.", startLine, endLine);
      return;
    }

    if (!range.hasUsableRange && !resolvedByAnchor) {
      record("invalid", finding, index, `Line range ${startLine}-${endLine} is out of range (source has ${lines.length} lines), and no unique source anchor could validate it.`, startLine, endLine);
      return;
    }

    const targetLines = lines.slice(startLine - 1, endLine);
    const targetBlock = targetLines.join("\n");
    const hasOriginalCode = typeof finding.originalCode === "string" && finding.originalCode.length > 0;
    if (finding.originalCode && !anchorMatchesRange(lines, finding.originalCode, startLine, endLine, allowIndentMatch)) {
      record("invalid", finding, index, "originalCode conflicts with the resolved source range.", startLine, endLine);
      return;
    }
    if (finding.originalLine && !anchorMatchesRange(lines, finding.originalLine, startLine, endLine, allowIndentMatch)) {
      record("invalid", finding, index, "originalLine conflicts with the resolved source range.", startLine, endLine);
      return;
    }
    let replacement;
    if (searchText !== undefined && searchText !== null) {
      if (typeof searchText !== "string" || !searchText.length) {
        record("invalid", finding, index, "searchText must be a non-empty exact source match.", startLine, endLine);
        return;
      }
      const exactSearch = normalizeLineEndings(searchText);
      const first = targetBlock.indexOf(exactSearch);
      const second = first < 0 ? -1 : targetBlock.indexOf(exactSearch, first + exactSearch.length);
      if (first < 0) {
        record("stale", finding, index, "The exact searchText was not found in the targeted source range.", startLine, endLine);
        return;
      }
      if (second >= 0) {
        record("invalid", finding, index, "searchText occurs more than once in the target range; replacement is ambiguous.", startLine, endLine);
        return;
      }
      const replaceText = finding.replaceText ?? finding.patch?.replaceText ?? finding.fixedCode ?? finding.fixedLine;
      if (typeof replaceText !== "string") {
        record("manual", finding, index, "No replacement text accompanies the exact searchText.", startLine, endLine);
        return;
      }
      replacement = `${targetBlock.slice(0, first)}${normalizeLineEndings(replaceText)}${targetBlock.slice(first + exactSearch.length)}`;
    } else {
      const explicitReplacement = finding.fixedCode ?? finding.fixedLine ?? finding.replaceText;
      if (explicitReplacement === undefined || explicitReplacement === null) {
        if (typeof finding.fix !== "string" || !finding.fix.trim() || isProseFix(finding.fix)) {
          record("manual", finding, index, "No safe replacement code was supplied; explanation-only fixes require manual editing.", startLine, endLine);
          return;
        }
        replacement = normalizeLineEndings(finding.fix);
      } else if (typeof explicitReplacement !== "string") {
        record("invalid", finding, index, "Replacement content must be a string.", startLine, endLine);
        return;
      } else {
        replacement = normalizeLineEndings(explicitReplacement);
      }
    }

    if (!replacement.trim()) {
      record("invalid", finding, index, "An empty replacement would delete the targeted source.", startLine, endLine);
      return;
    }
    if (replacement.includes("\0")) {
      record("invalid", finding, index, "Replacement contains a null character.", startLine, endLine);
      return;
    }
    if (targetBlock === replacement) {
      record("skipped", finding, index, "Replacement is identical to the current source.", startLine, endLine);
      return;
    }
    const commentOnly = isCommentOutFix(targetBlock, replacement);
    // Prose detection is a secondary safeguard; exact anchors and typed patch
    // fields above are the primary validation of a proposed replacement.
    if (isProseFix(replacement) && !finding.searchText && !hasOriginalCode && !finding.originalLine) {
      record("manual", finding, index, "Replacement does not look like code and has no exact source anchor.", startLine, endLine);
      return;
    }

    const originalIndent = targetLines[0]?.match(/^(\s*)/)?.[1] || "";
    const replacementLines = replacement.split("\n");
    if (originalIndent && !replacementLines[0]?.startsWith(originalIndent)) {
      replacement = replacementLines.map((line) => line.trim() ? `${originalIndent}${line.trimStart()}` : line).join("\n");
    }
    candidates.push({ finding, index, findingId: stableFindingId(finding, index, startLine, endLine), startLine, endLine, targetBlock, replacement, commentOnly });
  });

  // Interval sweep forms connected overlap components, including transitive
  // intersections (A overlaps B and B overlaps C even if A does not overlap C).
  const sorted = [...candidates].sort((a, b) => a.startLine - b.startLine || a.endLine - b.endLine || a.index - b.index);
  const clusters = [];
  let cluster = [];
  let clusterEnd = 0;
  for (const candidate of sorted) {
    if (cluster.length && candidate.startLine <= clusterEnd) {
      cluster.push(candidate);
      clusterEnd = Math.max(clusterEnd, candidate.endLine);
    } else {
      if (cluster.length) clusters.push(cluster);
      cluster = [candidate];
      clusterEnd = candidate.endLine;
    }
  }
  if (cluster.length) clusters.push(cluster);

  const accepted = [];
  for (const group of clusters) {
    if (group.length === 1) {
      if (group[0].commentOnly) record("invalid", group[0].finding, group[0].index, "Replacement only comments out existing code.", group[0].startLine, group[0].endLine);
      else accepted.push(group[0]);
      continue;
    }
    const identical = group.every((item) => item.startLine === group[0].startLine && item.endLine === group[0].endLine && item.replacement === group[0].replacement);
    const ranked = [...group].sort((a, b) => {
      const rankA = SEVERITY_RANK[String(a.finding.severity || "low").toLowerCase()] || 0;
      const rankB = SEVERITY_RANK[String(b.finding.severity || "low").toLowerCase()] || 0;
      if (rankA !== rankB) return rankB - rankA;
      if (a.commentOnly !== b.commentOnly) return a.commentOnly ? 1 : -1;
      return a.index - b.index;
    });
    const winner = ranked[0];
    if (winner.commentOnly) {
      record("invalid", winner.finding, winner.index, "Replacement only comments out existing code.", winner.startLine, winner.endLine);
    } else accepted.push(winner);
    const groupStart = Math.min(...group.map((item) => item.startLine));
    const groupEnd = Math.max(...group.map((item) => item.endLine));
    for (const loser of ranked.slice(1)) {
      const status = identical ? "skipped" : "conflicting";
      const directlyOverlapsWinner = Math.max(loser.startLine, winner.startLine) <= Math.min(loser.endLine, winner.endLine);
      const reason = identical
        ? `Identical replacement already represented by finding ${winner.findingId}.`
        : directlyOverlapsWinner
          ? `conflicts with another fix on line ${winner.startLine} (finding ${winner.findingId}; connected range ${groupStart}-${groupEnd}).`
          : `conflicts transitively in the connected overlap group led by finding ${winner.findingId} (range ${groupStart}-${groupEnd}).`;
      record(status, loser.finding, loser.index, reason, loser.startLine, loser.endLine);
    }
  }

  // Line ranges are inclusive, so adjacent lines do not overlap. Apply from
  // the bottom upward to keep the original line coordinates stable.
  accepted.sort((a, b) => b.startLine - a.startLine || b.endLine - a.endLine);
  for (const item of accepted) {
    const replacementLines = item.replacement.split("\n");
    lines.splice(item.startLine - 1, item.endLine - item.startLine + 1, ...replacementLines);
    applied.push(item.finding);
    record("applied", item.finding, item.index, "Patch applied against the validated source range.", item.startLine, item.endLine);
  }

  return { newCode: lines.join(newline), applied, skipped, outcomes };
};

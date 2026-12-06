import { createHash } from "node:crypto";

const normalizeEol = (value) => String(value).replace(/\r\n|\r/g, "\n");
const linesOf = (value) => normalizeEol(value).split("\n");
const languageAllowsIndentMatch = (language, source) => {
  const lang = String(language || "").toLowerCase();
  if (!["javascript", "js", "typescript", "ts", "tsx", "jsx", "react", "java", "c", "cpp", "c++", "nodejs"].includes(lang)) return false;
  if ((lang === "java" && source.includes('"""')) || (["javascript", "js", "typescript", "ts", "nodejs"].includes(lang) && source.includes("`")) || (["cpp", "c++"].includes(lang) && /R"[^\n]*\(/.test(source)) || (lang === "c" && /\\\n/.test(source))) return false;
  if (["jsx", "tsx", "react"].includes(lang) && /<\/?[A-Za-z][^>]*>/.test(source)) return false;
  return true;
};
const findLineBlocks = (sourceLines, anchor, ignoreIndent) => {
  const needle = linesOf(anchor).map((line) => ignoreIndent ? line.replace(/^[\t ]+/, "") : line);
  const found = [];
  for (let i = 0; i <= sourceLines.length - needle.length; i += 1) {
    if (sourceLines.slice(i, i + needle.length).map((line) => ignoreIndent ? line.replace(/^[\t ]+/, "") : line).every((line, j) => line === needle[j])) {
      found.push({ startLine: i + 1, endLine: i + needle.length });
    }
  }
  return found;
};
const findTextBlocks = (source, needle) => {
  const haystack = normalizeEol(source);
  const target = normalizeEol(needle);
  const found = [];
  let from = 0;
  while (target && from <= haystack.length) {
    const index = haystack.indexOf(target, from);
    if (index < 0) break;
    const startLine = haystack.slice(0, index).split("\n").length;
    found.push({ startLine, endLine: startLine + target.split("\n").length - 1, index });
    from = index + Math.max(1, target.length);
  }
  return found;
};
const canonicalBlockAt = (source, startLine, endLine) => linesOf(source).slice(startLine - 1, endLine).join("\n");
const withBaseIndent = (original, replacement) => {
  const baseIndent = original.split("\n")[0]?.match(/^[\t ]*/)?.[0] || "";
  const parts = normalizeEol(replacement).split("\n");
  if (!baseIndent || parts[0]?.startsWith(baseIndent)) return parts.join("\n");
  return parts.map((line) => line.trim() ? `${baseIndent}${line.trimStart()}` : line).join("\n");
};

export const reviewedSourceIdentity = (source) => createHash("sha256").update(String(source), "utf8").digest("hex");

/** Resolve model-authored patch hints into an exact, source-verified patch. */
export const resolveFindingPatch = (finding, source, language, findingId) => {
  const fail = (reason) => ({ patch: null, reason });
  if (finding.isManual || finding.manual) return fail("The correction requires coordinated or manual changes.");
  const hasReplacement = typeof finding.fixedCode === "string" && finding.fixedCode.length > 0
    ? finding.fixedCode
    : typeof finding.fixedLine === "string" && finding.fixedLine.length > 0
      ? finding.fixedLine
      : null;
  const searchText = typeof finding.searchText === "string" && finding.searchText.length ? finding.searchText : null;
  const originalCode = typeof finding.originalCode === "string" && finding.originalCode.length ? finding.originalCode : null;
  const originalLine = typeof finding.originalLine === "string" && finding.originalLine.length ? finding.originalLine : null;
  const anchor = originalCode || originalLine || searchText;
  if (!anchor) return fail("No exact original-source anchor was supplied.");

  const sourceLines = linesOf(source);
  const allowIndent = languageAllowsIndentMatch(language, source);
  let matches = findLineBlocks(sourceLines, anchor, false);
  if (!matches.length && allowIndent) matches = findLineBlocks(sourceLines, anchor, true);
  if (!matches.length && searchText) {
    matches = findTextBlocks(source, anchor).map(({ startLine, endLine }) => ({ startLine, endLine }));
  }
  if (matches.length !== 1) return fail(matches.length > 1 ? "The original-source anchor is ambiguous." : "The original-source anchor does not match the submitted code.");

  const { startLine, endLine } = matches[0];
  const exactOriginal = canonicalBlockAt(source, startLine, endLine);
  if (originalCode && originalLine) {
    let lineMatches = findLineBlocks(sourceLines, originalLine, false);
    if (!lineMatches.length && allowIndent) lineMatches = findLineBlocks(sourceLines, originalLine, true);
    if (!lineMatches.length) {
      lineMatches = findTextBlocks(exactOriginal, originalLine).map(({ startLine: relativeStart, endLine: relativeEnd }) => ({
        startLine: startLine + relativeStart - 1,
        endLine: startLine + relativeEnd - 1,
      }));
    }
    if (lineMatches.length !== 1 || lineMatches[0].startLine < startLine || lineMatches[0].endLine > endLine) {
      return fail("originalLine does not identify source inside originalCode.");
    }
  }
  if (searchText) {
    const target = normalizeEol(exactOriginal);
    const needle = normalizeEol(searchText);
    const first = target.indexOf(needle);
    if (first < 0 || target.indexOf(needle, first + needle.length) >= 0) return fail("searchText does not identify one exact location inside the verified source range.");
  }

  let replacement;
  if (searchText) {
    if (typeof finding.replaceText !== "string") return fail("searchText has no replacement text.");
    const target = normalizeEol(exactOriginal);
    const needle = normalizeEol(searchText);
    const at = target.indexOf(needle);
    replacement = `${target.slice(0, at)}${normalizeEol(finding.replaceText)}${target.slice(at + needle.length)}`;
  } else if (hasReplacement !== null) {
    replacement = withBaseIndent(exactOriginal, hasReplacement);
  } else {
    return fail("No replacement code was supplied.");
  }
  if (!replacement.trim() || replacement.includes("\0")) return fail("The proposed replacement is empty or contains invalid content.");
  if (normalizeEol(replacement) === exactOriginal) return fail("The proposed replacement does not change the verified source.");

  const patch = {
    findingId,
    startLine,
    endLine,
    originalCode: exactOriginal,
    replacementCode: normalizeEol(replacement),
    reviewedSourceId: reviewedSourceIdentity(source),
    status: "ready",
  };
  return { patch, reason: "Patch source anchor verified against the submitted code." };
};

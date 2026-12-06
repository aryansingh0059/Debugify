const SEVERITY_POINTS = Object.freeze({ critical: 30, high: 20, medium: 10, low: 5 });
const SEVERITIES = Object.keys(SEVERITY_POINTS);

const normalizeIdentityPart = (value) => String(value || "")
  .trim()
  .toLowerCase()
  .replace(/\s+/g, " ");

const normalizedIssueType = (finding) => finding.issueType ||
  ((finding.certainty || "confirmed") === "confirmed" ? "bug" : "risk");

const findingIdentity = (finding, index) => {
  const line = Number.isInteger(finding.line) ? finding.line : 0;
  const startLine = Number.isInteger(finding.startLine) ? finding.startLine : line;
  const endLine = Number.isInteger(finding.endLine) ? finding.endLine : line;
  const category = normalizeIdentityPart(finding.category);
  const rootCause = normalizeIdentityPart(finding.rootCause || finding.groupId || finding.cause);
  const issue = normalizeIdentityPart(finding.issue || finding.description);
  const identity = rootCause ? `cause:${rootCause}` : issue ? `issue:${issue}` : `item:${index}`;
  return `${category}|${startLine}:${endLine}|${identity}`;
};

const deduplicateForScoring = (findings) => {
  const groups = new Map();
  findings.forEach((finding, index) => {
    const key = findingIdentity(finding, index);
    const current = groups.get(key);
    const points = SEVERITY_POINTS[finding.severity] ?? 0;
    const currentPoints = current ? (SEVERITY_POINTS[current.severity] ?? 0) : -1;
    const certainty = current?.certainty === "confirmed" || (finding.certainty || "confirmed") === "confirmed"
      ? "confirmed" : "context-dependent";
    if (!current || points > currentPoints) {
      groups.set(key, { ...finding, certainty, _findingIndices: current ? [...current._findingIndices, index] : [index] });
    } else {
      current._findingIndices.push(index);
      current.certainty = certainty;
      if (normalizedIssueType(finding) === "bug") current.issueType = "bug";
    }
  });
  return [...groups.values()];
};

const scoreStatus = (score) => {
  if (score >= 90) return "EXCELLENT";
  if (score >= 80) return "GOOD";
  if (score >= 60) return "FAIR";
  if (score >= 40) return "NEEDS WORK";
  return "CRITICAL RISK";
};

/** Deterministic score and counters, calculated only from validated review data. */
export const computeReviewMetrics = (
  findings = [],
  recommendations = [],
  { syntaxStatus = null, complexityAnalysis = null } = {},
) => {
  const safeFindings = Array.isArray(findings) ? findings : [];
  const safeRecommendations = Array.isArray(recommendations) ? recommendations : [];
  const severityCounts = Object.fromEntries(SEVERITIES.map((severity) => [severity,
    safeFindings.filter((finding) => finding.severity === severity).length,
  ]));
  const certaintyCounts = {
    confirmed: safeFindings.filter((finding) => (finding.certainty || "confirmed") === "confirmed").length,
    "context-dependent": safeFindings.filter((finding) => finding.certainty === "context-dependent").length,
  };
  const scoredFindings = deduplicateForScoring(safeFindings);
  // Issue type describes what a finding is; severity describes its impact.
  // Context-dependent findings remain warnings even when their estimated
  // severity is high. Legacy normalized findings receive issueType in the
  // response validator before reaching this function.
  const bugs = scoredFindings.filter((finding) =>
    normalizedIssueType(finding) === "bug" && (finding.certainty || "confirmed") === "confirmed",
  ).length;
  const warnings = scoredFindings.filter((finding) =>
    normalizedIssueType(finding) === "risk" || finding.certainty === "context-dependent",
  ).length;
  const deductions = scoredFindings.map((finding) => ({
    severity: finding.severity,
    certainty: finding.certainty,
    amount: SEVERITY_POINTS[finding.severity] ?? 0,
    findingIndices: finding._findingIndices,
    reason: finding._findingIndices.length > 1
      ? `${finding._findingIndices.length} findings share one root cause at this location; deduct once at the highest severity.`
      : `One ${finding.severity}-severity finding.`,
  })).filter((item) => item.amount > 0);
  const totalDeduction = deductions.reduce((sum, item) => sum + item.amount, 0);
  const beforeCaps = Math.max(0, 100 - totalDeduction);

  const caps = [];
  const hasConfirmed = (severity) => safeFindings.some((finding) =>
    finding.severity === severity && (finding.certainty || "confirmed") === "confirmed");
  if (hasConfirmed("critical")) caps.push({ maximum: 39, reason: "A confirmed critical finding is present." });
  if (hasConfirmed("high")) caps.push({ maximum: 59, reason: "A confirmed high-severity finding is present." });
  const confirmedSyntax = syntaxStatus === "invalid" || safeFindings.some((finding) =>
    ["syntax", "compile-error"].includes(String(finding.category || "").toLowerCase()) &&
    (finding.certainty || "confirmed") === "confirmed");
  if (confirmedSyntax) caps.push({ maximum: 39, reason: "The submitted source has confirmed syntax or compilation errors." });

  const terminationRisk = complexityAnalysis?.original?.terminationRisk || "none";
  if (terminationRisk === "confirmed-unintended") {
    caps.push({ maximum: 39, reason: "Unintended non-termination is confirmed for valid execution." });
  } else if (terminationRisk === "possible-unintended") {
    caps.push({ maximum: 59, reason: "Unintended non-termination is possible on valid inputs." });
  }
  const appliedCap = caps.length ? Math.min(...caps.map((cap) => cap.maximum)) : null;
  const score = appliedCap === null ? beforeCaps : Math.min(beforeCaps, appliedCap);
  const status = scoreStatus(score);
  const scoreBreakdown = {
    startingScore: 100,
    severityCounts,
    issueTypeCounts: {
      bug: scoredFindings.filter((finding) => normalizedIssueType(finding) === "bug").length,
      risk: scoredFindings.filter((finding) => normalizedIssueType(finding) === "risk").length,
    },
    certaintyCounts,
    deductions,
    totalDeduction,
    recommendationDeduction: 0,
    beforeCaps,
    caps,
    appliedCap,
    finalScore: score,
    status,
  };
  return { bugs, warnings, suggestions: safeRecommendations.length, score, status, severityCounts, scoreBreakdown };
};

export { SEVERITY_POINTS, scoreStatus };

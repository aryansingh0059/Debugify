const normalize = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();

/** Evaluate already-produced responses; no provider calls or source execution occur here. */
export const evaluateBenchmarkResponses = (cases, responses) => {
  const byId = new Map(responses.map((entry) => [entry.id, entry]));
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let severityMatched = 0;
  let severityExpected = 0;
  let complexityMatched = 0;
  let complexityExpected = 0;
  let patchMatched = 0;
  let patchExpected = 0;
  let reliable = 0;
  let recommendationTruePositive = 0;
  let recommendationFalsePositive = 0;
  let recommendationFalseNegative = 0;
  const details = [];

  for (const benchmark of cases) {
    const result = byId.get(benchmark.id);
    const response = result?.response;
    const isCanonical = Boolean(response && Array.isArray(response.findings) &&
      Array.isArray(response.recommendations) && response.complexityAnalysis?.original &&
      Number.isFinite(response.healthScore) && response.scoreBreakdown &&
      typeof response.reviewedSourceId === "string");
    if (isCanonical) reliable += 1;
    const expected = benchmark.expectedFindings || [];
    const actual = Array.isArray(response?.findings) ? [...response.findings] : [];
    const matched = [];
    for (const item of expected) {
      const index = actual.findIndex((finding) => finding.category === item.category && finding.issueType === item.issueType);
      if (index < 0) { falseNegative += 1; continue; }
      const [finding] = actual.splice(index, 1);
      matched.push(finding);
      truePositive += 1;
      severityExpected += 1;
      if ((item.severities || []).includes(finding.severity)) severityMatched += 1;
    }
    falsePositive += actual.length;
    const expectedRecommendations = benchmark.expectedRecommendations || [];
    const actualRecommendations = Array.isArray(response?.recommendations) ? response.recommendations : [];
    let matchedRecommendations = 0;
    for (const category of expectedRecommendations) {
      const matchedRecommendation = actualRecommendations.some((item) => item.category === category || `${item.title || ""} ${item.description || ""}`.toLowerCase().includes(category));
      if (matchedRecommendation) { recommendationTruePositive += 1; matchedRecommendations += 1; }
      else recommendationFalseNegative += 1;
    }
    recommendationFalsePositive += Math.max(0, actualRecommendations.length - matchedRecommendations);
    const expectedComplexity = benchmark.complexity || {};
    const analysis = response?.complexityAnalysis?.original;
    for (const [dimension, expectedValue] of Object.entries(expectedComplexity)) {
      complexityExpected += 1;
      const actualValue = dimension === "space" ? analysis?.auxiliarySpace?.value : analysis?.timeComplexity?.value;
      if (normalize(actualValue) === normalize(expectedValue)) complexityMatched += 1;
    }
    if (benchmark.patchOutcome && benchmark.patchOutcome !== "none") {
      patchExpected += 1;
      const gotPatch = matched.some((finding) => finding.patch?.status === "ready" && !finding.isManual);
      if (benchmark.patchOutcome === "automatic" ? gotPatch : !gotPatch) patchMatched += 1;
    }
    details.push({ id: benchmark.id, reliable: isCanonical, expected: expected.length, matched: matched.length });
  }
  const precision = truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 1;
  const recall = truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 1;
  return {
    methodology: "Expected finding category+issueType matching; severity accepted-range accuracy; exact normalized complexity bounds; automatic/manual patch outcome; canonical response reliability.",
    counts: { truePositive, falsePositive, falseNegative },
    precision, recall,
    recommendationPrecision: recommendationTruePositive + recommendationFalsePositive ? recommendationTruePositive / (recommendationTruePositive + recommendationFalsePositive) : null,
    recommendationRecall: recommendationTruePositive + recommendationFalseNegative ? recommendationTruePositive / (recommendationTruePositive + recommendationFalseNegative) : null,
    severityAccuracy: severityExpected ? severityMatched / severityExpected : null,
    complexityAccuracy: complexityExpected ? complexityMatched / complexityExpected : null,
    patchSuccess: patchExpected ? patchMatched / patchExpected : null,
    responseReliability: cases.length ? reliable / cases.length : null,
    evaluated: cases.length,
    details,
  };
};

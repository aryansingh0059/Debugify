const legacyDimension = (value, explanation, isTime) => {
  const text = typeof value === 'string' ? value : 'Unknown';
  const status = text === 'N/A' ? 'not-applicable' : /^unknown$/i.test(text) ? 'unknown' : 'analyzed';
  return {
    status,
    value: status === 'analyzed' ? text : null,
    explanation: explanation || 'No complexity explanation was supplied.',
    assumptions: [],
    ...(isTime ? { cases: { bestCase: null, averageCase: null, worstCase: null } } : {}),
  };
};

export const getComplexityPresentation = (review) => {
  if (review?.complexityAnalysis?.original) {
    return {
      original: review.complexityAnalysis.original,
      corrected: review.complexityAnalysis.corrected || null,
    };
  }
  if (!review?.timeComplexity && !review?.spaceComplexity) return null;
  const timeComplexity = legacyDimension(review.timeComplexity, review.timeComplexityExplanation, true);
  const auxiliarySpace = legacyDimension(review.spaceComplexity, review.spaceComplexityExplanation, false);
  const status = [timeComplexity.status, auxiliarySpace.status].includes('unknown')
    ? 'unknown'
    : [timeComplexity.status, auxiliarySpace.status].every((item) => item === 'not-applicable')
      ? 'not-applicable'
      : 'analyzed';
  return {
    original: { status, target: 'Submitted snippet', timeComplexity, auxiliarySpace },
    corrected: null,
  };
};

export const complexityStatusLabel = (status) => ({
  analyzed: 'ANALYZED',
  'potentially-non-terminating': 'MAY NOT TERMINATE',
  'non-terminating': 'NON-TERMINATING',
  'not-executable': 'NOT EXECUTABLE',
  'insufficient-context': 'INSUFFICIENT CONTEXT',
  'not-applicable': 'NOT APPLICABLE',
  unknown: 'UNKNOWN',
}[status] || 'UNKNOWN');

export const complexityValueLabel = (dimension, isTime = false) => {
  if (dimension?.value) return dimension.value;
  if (isTime && ['potentially-non-terminating', 'non-terminating'].includes(dimension?.status)) {
    return 'No finite worst-case bound';
  }
  if (dimension?.status === 'not-executable') return 'Unavailable';
  if (dimension?.status === 'insufficient-context') return 'Unknown (insufficient context)';
  if (dimension?.status === 'not-applicable') return 'Not applicable';
  return 'Unknown';
};

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  complexityStatusLabel,
  complexityValueLabel,
  getComplexityPresentation,
} from './complexityDisplay.js';

test('supports legacy complexity API fields', () => {
  const shown = getComplexityPresentation({
    timeComplexity: 'O(n)', timeComplexityExplanation: 'One pass.',
    spaceComplexity: 'O(1)', spaceComplexityExplanation: 'Fixed extra storage.',
  });
  assert.equal(shown.original.timeComplexity.value, 'O(n)');
  assert.equal(shown.original.auxiliarySpace.value, 'O(1)');
  assert.equal(shown.corrected, null);
});

test('prefers structured original and corrected analysis', () => {
  const original = { status: 'potentially-non-terminating', timeComplexity: { status: 'potentially-non-terminating', value: null } };
  const corrected = { status: 'analyzed', estimate: true, timeComplexity: { value: 'O(log n)' } };
  assert.deepEqual(getComplexityPresentation({ complexityAnalysis: { original, corrected } }), { original, corrected });
});

test('labels non-termination and unavailable complexity honestly', () => {
  assert.equal(complexityValueLabel({ status: 'potentially-non-terminating', value: null }, true), 'No finite worst-case bound');
  assert.equal(complexityValueLabel({ status: 'insufficient-context', value: null }, true), 'Unknown (insufficient context)');
  assert.equal(complexityValueLabel({ status: 'not-executable', value: null }, true), 'Unavailable');
  assert.equal(complexityStatusLabel('potentially-non-terminating'), 'MAY NOT TERMINATE');
});

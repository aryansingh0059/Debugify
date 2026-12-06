import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyFixes } from '../../client/src/utils/applyFixes.js';
import { compareSyntaxValidation, createUndoSnapshot, resolveUndo, runFixTransaction, tryAcquireFixOperation } from '../../client/src/utils/fixTransaction.js';

const outcome = (code, findings, options) => applyFixes(code, findings, options);
const simpleFix = (line = 1, replacement = 'const value = 2;') => ({ id: `fix-${line}`, line, fixedCode: replacement });

// An unanchored patch must not move from its reviewed source to edited content.
{
  const result = outcome('const value = 1;\n', [simpleFix()], { reviewedSource: 'const value = 0;\n' });
  assert.equal(result.applied.length, 0);
  assert.equal(result.outcomes.stale.length, 1);
}

// Exact anchors permit a changed file only when the targeted text still matches.
{
  const result = outcome('const value = 1;\n// user edit\n', [{ line: 1, originalLine: 'const value = 1;', fixedCode: 'const value = 2;' }], { reviewedSource: 'const value = 0;\n' });
  assert.equal(result.applied.length, 1);
}

// Undo restores the exact previous text only while the post-fix snapshot is current.
{
  const snapshot = createUndoSnapshot({ before: 'a\r\n\r\n', after: 'b\r\n\r\n', language: 'javascript' });
  assert.deepEqual(resolveUndo(snapshot, 'b\r\n\r\n', 'javascript'), { success: true, code: 'a\r\n\r\n' });
  assert.equal(resolveUndo(snapshot, 'manual edit', 'javascript').success, false);
  assert.equal(resolveUndo(snapshot, 'b\r\n\r\n', 'python').success, false);
}

// A syntax regression rolls back the entire proposal instead of committing a partial state.
{
  const calls = [];
  const result = await runFixTransaction({
    source: 'const value = 1;', language: 'javascript', findings: [simpleFix()],
    apply: outcome,
    validateSyntax: async (code) => { calls.push(code); return { status: code.includes('= 2') ? 'invalid' : 'valid', error: 'parse failed' }; },
    isSnapshotCurrent: () => true,
  });
  assert.equal(result.rolledBack, true);
  assert.equal(result.validationOutcome, 'regression');
  assert.equal(result.applied.length, 0);
  assert.equal(result.outcomes.applied.length, 0);
  assert.equal(calls.length, 2);
}

// Manual edits or language changes during asynchronous validation make the proposal stale.
for (const change of ['code', 'language']) {
  let currentCode = 'const value = 1;';
  let currentLanguage = 'javascript';
  const result = await runFixTransaction({
    source: 'const value = 1;', language: 'javascript', findings: [simpleFix()],
    apply: outcome,
    validateSyntax: async () => {
      if (change === 'code') currentCode = 'const value = 99;';
      else currentLanguage = 'python';
      return { status: 'valid' };
    },
    isSnapshotCurrent: () => currentCode === 'const value = 1;' && currentLanguage === 'javascript',
  });
  assert.equal(result.status, 'stale', `${change} change must reject the transaction`);
  assert.equal(result.applied.length, 0);
}

// A source change while the proposed-source validation request is pending also rejects the result.
{
  let currentCode = 'const value = 1;';
  let validationCalls = 0;
  const result = await runFixTransaction({
    source: currentCode, language: 'javascript', findings: [simpleFix()], apply: outcome,
    validateSyntax: async () => {
      validationCalls += 1;
      if (validationCalls === 2) await Promise.resolve().then(() => { currentCode = 'const value = 99;'; });
      return { status: 'valid' };
    },
    isSnapshotCurrent: () => currentCode === 'const value = 1;',
  });
  assert.equal(result.success, false);
  assert.equal(result.status, 'stale');
  assert.equal(result.applied.length, 0);
}

// Unavailable validation requires explicit confirmation and remains labeled unvalidated.
{
  let calls = 0;
  const result = await runFixTransaction({
    source: 'const value = 1;', language: 'javascript', findings: [simpleFix()], apply: outcome,
    validateSyntax: async () => (++calls === 1 ? { status: 'unavailable' } : { status: 'timeout' }),
    isSnapshotCurrent: () => true,
    confirmUnvalidated: async ({ validationOutcome }) => validationOutcome === 'timeout',
  });
  assert.equal(result.success, true);
  assert.equal(result.validationStatus, 'timeout');
  assert.equal(result.validationOutcome, 'timeout');
  assert.match(result.validationWarning, /after confirmation/);
  assert.match(result.correctnessWarning, /does not verify functional behavior or security/);
}

// Existing syntax errors are compared instead of blocking unrelated corrections.
{
  const diagnostic = { checker: 'typescript-parser', severity: 'error', message: "';' expected", line: 4 };
  const unchanged = await runFixTransaction({
    source: 'const x = 1', language: 'javascript', findings: [simpleFix()], apply: outcome,
    validateSyntax: async () => ({ status: 'invalid', diagnostics: [diagnostic] }),
    isSnapshotCurrent: () => true,
  });
  assert.equal(unchanged.success, true);
  assert.equal(unchanged.validationOutcome, 'unchanged-errors');

  const improved = await runFixTransaction({
    source: 'const x = 1', language: 'javascript', findings: [simpleFix()], apply: outcome,
    validateSyntax: async (code) => ({ status: 'invalid', diagnostics: code.includes('= 2') ? [diagnostic] : [diagnostic, { ...diagnostic, message: "'}' expected" }] }),
    isSnapshotCurrent: () => true,
  });
  assert.equal(improved.success, true);
  assert.equal(improved.validationOutcome, 'improved');
}

// Non-comparable checker outcomes require confirmation; declining leaves no proposal to commit.
{
  const result = await runFixTransaction({
    source: 'const value = 1;', language: 'unsupported-language', findings: [simpleFix()], apply: outcome,
    validateSyntax: async () => ({ status: 'unsupported', reason: 'No checker for this language.' }),
    isSnapshotCurrent: () => true,
    confirmUnvalidated: async () => false,
  });
  assert.equal(result.success, false);
  assert.equal(result.needsConfirmation, true);
  assert.equal(result.validationOutcome, 'unsupported');
  assert.equal(result.newCode, 'const value = 1;');
}

// Diagnostic comparison ignores line shifts, accepts a pure improvement, and catches newly introduced errors.
{
  const before = { status: 'invalid', diagnostics: [{ checker: 'parser', message: 'expected ;', line: 2 }] };
  assert.equal(compareSyntaxValidation(before, { status: 'invalid', diagnostics: [{ checker: 'parser', message: 'expected ;', line: 8 }] }), 'unchanged-errors');
  assert.equal(compareSyntaxValidation({ ...before, diagnostics: [...before.diagnostics, { checker: 'parser', message: 'unexpected token' }] }, before), 'improved');
  assert.equal(compareSyntaxValidation(before, { status: 'invalid', diagnostics: [...before.diagnostics, { checker: 'parser', message: 'unexpected token' }] }), 'regression');
  assert.equal(compareSyntaxValidation({ status: 'valid' }, { status: 'valid' }), 'passed');
  assert.equal(compareSyntaxValidation({ status: 'unsupported' }, { status: 'unsupported' }), 'unsupported');
  assert.equal(compareSyntaxValidation({ status: 'unavailable' }, { status: 'unavailable' }), 'unavailable');
  assert.equal(compareSyntaxValidation({ status: 'timeout' }, { status: 'timeout' }), 'timeout');
  assert.equal(compareSyntaxValidation({ status: 'error' }, { status: 'error' }), 'error');
}

// No applicable patches means no checker request and no candidate code.
{
  let validationCalls = 0;
  const result = await runFixTransaction({
    source: 'const value = 1;', language: 'javascript', findings: [], apply: outcome,
    validateSyntax: async () => { validationCalls += 1; return { status: 'valid' }; },
    isSnapshotCurrent: () => true,
  });
  assert.equal(result.success, false);
  assert.equal(result.noValidFixes, true);
  assert.equal(validationCalls, 0);
}

// A thrown checker request is an error outcome and cannot commit without confirmation.
{
  const result = await runFixTransaction({
    source: 'const value = 1;', language: 'javascript', findings: [simpleFix()], apply: outcome,
    validateSyntax: async () => { throw new Error('checker transport failed'); },
    isSnapshotCurrent: () => true,
  });
  assert.equal(result.success, false);
  assert.equal(result.validationOutcome, 'error');
  assert.equal(result.needsConfirmation, true);
}

// Partial success preserves independent fixes and structured conflicts.
{
  const source = 'const first = 1;\nconst second = 2;\nconst third = 3;';
  const findings = [
    { id: 'wide', startLine: 1, endLine: 2, fixedCode: 'const first = 10;\nconst second = 20;' },
    { id: 'overlap', line: 2, fixedCode: 'const second = 200;' },
    { id: 'independent', line: 3, fixedCode: 'const third = 30;' },
  ];
  const result = await runFixTransaction({
    source, language: 'javascript', findings, apply: outcome,
    validateSyntax: async () => ({ status: 'valid' }), isSnapshotCurrent: () => true,
  });
  assert.equal(result.applied.length, 2);
  assert.equal(result.outcomes.conflicting.length, 1);
  assert.equal(result.newCode, 'const first = 10;\nconst second = 20;\nconst third = 30;');
}

// The page-level synchronous lock rejects overlapping operations and releases after completion.
{
  const lock = { current: false };
  const release = tryAcquireFixOperation(lock);
  assert.equal(typeof release, 'function');
  assert.equal(tryAcquireFixOperation(lock), null);
  release();
  assert.equal(typeof tryAcquireFixOperation(lock), 'function');
}

// UI wiring prevents stale reports from appearing current and offers an updated review action.
{
  const panel = await readFile(new URL('../../client/src/components/ReviewPanel.jsx', import.meta.url), 'utf8');
  const page = await readFile(new URL('../../client/src/pages/ReviewPage.jsx', import.meta.url), 'utf8');
  assert.match(panel, /if \(isStale\)/);
  assert.match(panel, /RE-REVIEW UPDATED CODE/);
  assert.match(panel, /applicableFindings\.length > 0/);
  assert.match(panel, /functionality or security/);
  assert.match(page, /confirmUnvalidated: confirmUnvalidatedFix/);
  assert.match(page, /setLastFixValidation\(transaction\)/);
}

console.log('fix_transaction.test.js: all transaction regression assertions passed');

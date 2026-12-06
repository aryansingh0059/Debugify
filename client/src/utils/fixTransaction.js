const EMPTY_OUTCOMES = () => ({ applied: [], skipped: [], stale: [], conflicting: [], invalid: [], manual: [] });

const staleProposal = (outcomes, reason) => {
  const next = { ...EMPTY_OUTCOMES(), ...(outcomes || {}) };
  const moved = next.applied.map((item) => ({ ...item, status: "stale", reason }));
  next.stale = [...next.stale, ...moved];
  next.applied = [];
  return next;
};

const safeValidate = async (validateSyntax, code, language) => {
  try {
    const result = await validateSyntax(code, language);
    const status = result?.status || (result?.valid === true ? "valid" : result?.valid === false ? "invalid" : "unavailable");
    return { ...(result || {}), status };
  } catch (error) {
    return { status: "error", error: error?.message || "Syntax validation request failed." };
  }
};

const diagnosticKey = (item) => [
  String(item?.checker || "").toLowerCase(),
  String(item?.severity || "error").toLowerCase(),
  String(item?.message || item?.error || "").toLowerCase().replace(/\s+/g, " ").trim(),
].join("|");

const diagnosticDelta = (before = [], after = []) => {
  const counts = new Map();
  before.forEach((item) => counts.set(diagnosticKey(item), (counts.get(diagnosticKey(item)) || 0) + 1));
  let removed = 0;
  for (const item of after) {
    const key = diagnosticKey(item);
    const count = counts.get(key) || 0;
    if (count) counts.set(key, count - 1);
    else return { added: true, removed };
  }
  for (const count of counts.values()) removed += count;
  return { added: false, removed };
};

const unavailableOutcome = (original, proposed) => {
  const statuses = [original?.status, proposed?.status];
  if (statuses.includes("error")) return "error";
  if (statuses.includes("timeout")) return "timeout";
  if (statuses.includes("unsupported")) return "unsupported";
  if (statuses.includes("unavailable") || statuses.includes("skipped")) return "unavailable";
  return "error";
};

export const compareSyntaxValidation = (original, proposed) => {
  if (original?.status === "valid" && proposed?.status === "valid") return "passed";
  if (original?.status === "valid" && proposed?.status === "invalid") return "regression";
  if (original?.status === "invalid" && proposed?.status === "valid") return "improved";
  if (original?.status === "invalid" && proposed?.status === "invalid") {
    const isConfirmedError = (item) => !["warning", "info", "note"].includes(String(item?.severity || "error").toLowerCase());
    const before = (original.diagnostics || []).filter(isConfirmedError);
    const after = (proposed.diagnostics || []).filter(isConfirmedError);
    if (!before.length || !after.length) return "error";
    const delta = diagnosticDelta(before, after);
    if (delta.added) return "regression";
    return delta.removed ? "improved" : "unchanged-errors";
  }
  return unavailableOutcome(original, proposed);
};

const validationMessage = (outcome, original, proposed) => {
  if (outcome === "regression") return "The proposed code introduces new confirmed syntax errors.";
  const reason = proposed?.reason || proposed?.error || original?.reason || original?.error;
  return reason || `Syntax validation outcome was ${outcome}.`;
};

/** Builds and validates a proposed patch without changing editor state. */
export const runFixTransaction = async ({
  source,
  language,
  findings,
  apply,
  validateSyntax,
  isSnapshotCurrent,
  reviewedSource = source,
  reviewedSourceId,
  confirmUnvalidated,
}) => {
  const proposal = apply(source, findings, { reviewedSource, reviewedSourceId });
  const { newCode, applied, skipped, outcomes } = proposal;
  const base = { newCode: source, applied: [], skipped, outcomes, validationStatus: "skipped" };

  if (!applied.length || newCode === source) {
    return { ...base, status: "rejected", success: false, noValidFixes: true };
  }
  if (!isSnapshotCurrent()) {
    const reason = "Editor content, language, or review session changed while fixes were being prepared.";
    return { ...base, status: "stale", success: false, skipped: [...skipped, ...outcomes.applied.map((item) => ({ ...item, status: "stale", reason }))], outcomes: staleProposal(outcomes, reason), error: reason };
  }

  const originalValidation = await safeValidate(validateSyntax, source, language);
  if (!isSnapshotCurrent()) {
    const reason = "Editor content, language, or review session changed during syntax validation.";
    return { ...base, status: "stale", success: false, skipped: [...skipped, ...outcomes.applied.map((item) => ({ ...item, status: "stale", reason }))], outcomes: staleProposal(outcomes, reason), error: reason };
  }

  const proposedValidation = await safeValidate(validateSyntax, newCode, language);
  if (!isSnapshotCurrent()) {
    const reason = "Editor content, language, or review session changed during syntax validation.";
    return { ...base, status: "stale", success: false, skipped: [...skipped, ...outcomes.applied.map((item) => ({ ...item, status: "stale", reason }))], outcomes: staleProposal(outcomes, reason), error: reason };
  }

  const validationOutcome = compareSyntaxValidation(originalValidation, proposedValidation);
  if (validationOutcome === "regression") {
    const rejectionReason = validationMessage(validationOutcome, originalValidation, proposedValidation);
    const rolledBackFindings = outcomes.applied.map((item) => ({ ...item, status: "skipped", reason: "The complete proposed patch set was rolled back after confirmed syntax validation failure." }));
    const rolledBackOutcomes = { ...outcomes, applied: [], skipped: [...outcomes.skipped, ...rolledBackFindings] };
    return {
      ...base,
      skipped: [...skipped, ...rolledBackFindings],
      outcomes: rolledBackOutcomes,
      status: "rolledBack",
      success: false,
      rolledBack: true,
      validationStatus: proposedValidation.status,
      validationOutcome,
      originalValidation,
      validation: proposedValidation,
      error: rejectionReason,
    };
  }

  if (!["passed", "improved", "unchanged-errors"].includes(validationOutcome)) {
    const message = validationMessage(validationOutcome, originalValidation, proposedValidation);
    if (typeof confirmUnvalidated !== "function" || !(await confirmUnvalidated({ validationOutcome, originalValidation, proposedValidation, message }))) {
      return {
        ...base,
        status: "confirmation-required",
        success: false,
        needsConfirmation: true,
        validationStatus: proposedValidation.status,
        validationOutcome,
        originalValidation,
        validation: proposedValidation,
        error: message,
      };
    }
    if (!isSnapshotCurrent()) {
      const reason = "Editor content, language, or review session changed while validation confirmation was pending.";
      return { ...base, status: "stale", success: false, validationOutcome, originalValidation, validation: proposedValidation, error: reason };
    }
  }

  return {
    ...base,
    status: "applied",
    success: true,
    newCode,
    applied,
    validationOutcome,
    originalValidation,
    validationStatus: proposedValidation.status,
    validation: proposedValidation,
    validationWarning: validationOutcome === "unchanged-errors"
      ? "Existing syntax errors remain unchanged."
      : !["passed", "improved"].includes(validationOutcome)
        ? `Changes were applied after confirmation because syntax validation was ${validationOutcome}.`
        : null,
    correctnessWarning: "Syntax validation checks parsing or compilation only; it does not verify functional behavior or security.",
  };
};

export const createUndoSnapshot = ({ before, after, language, reviewSession }) => ({ before, after, language, reviewSession });

export const resolveUndo = (snapshot, currentCode, currentLanguage) => {
  if (!snapshot) return { success: false, reason: "There is no fix operation to undo." };
  if (currentCode !== snapshot.after || currentLanguage !== snapshot.language) {
    return { success: false, reason: "Undo was not applied because the source or language changed after the fix." };
  }
  return { success: true, code: snapshot.before };
};

export const tryAcquireFixOperation = (lockRef) => {
  if (!lockRef || lockRef.current) return null;
  lockRef.current = true;
  return () => { lockRef.current = false; };
};


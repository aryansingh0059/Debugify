/** Small request gate shared by the review hook and focused lifecycle tests. */
export const createReviewRequestGate = () => {
  let active = null;
  return {
    begin(id, controller) {
      active?.controller.abort();
      active = { id, controller };
    },
    isActive(id) { return active?.id === id; },
    cancel() {
      if (!active) return false;
      const current = active;
      active = null;
      current.controller.abort();
      return true;
    },
    finish(id) {
      if (!active || active.id !== id) return false;
      active = null;
      return true;
    },
  };
};

export const isReviewSnapshotCurrent = (reviewed, current) => Boolean(
  reviewed && current && reviewed.code === current.code && reviewed.language === current.language &&
  reviewed.session === current.session
);

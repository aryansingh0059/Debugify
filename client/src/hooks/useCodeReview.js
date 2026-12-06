import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/axios';
import { createReviewRequestGate } from '../utils/reviewRequest';

const requestError = (err) => {
  if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError') return null;
  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
    return { kind: 'timeout', message: 'The review request timed out. Retry the analysis; your editor contents are unchanged.' };
  }
  if (!err?.response) {
    return { kind: 'network', message: 'Debugify could not reach the review service. Check your connection and retry; your editor contents are unchanged.' };
  }
  if (err.response.status === 429) {
    return { kind: 'rate-limit', message: err.response.data?.error || 'The review service is rate limited. Wait briefly and retry.' };
  }
  return {
    kind: 'provider',
    message: err.response.data?.error || 'The review service could not complete this analysis. Retry shortly; your editor contents are unchanged.',
  };
};

export const useCodeReview = () => {
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [requestState, setRequestState] = useState('idle');
  const requestGateRef = useRef(null);
  if (!requestGateRef.current) requestGateRef.current = createReviewRequestGate();
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestGateRef.current.cancel();
    };
  }, []);

  const cancelReview = useCallback((state = 'cancelled') => {
    if (!requestGateRef.current.cancel()) return false;
    if (mountedRef.current) {
      setLoading(false);
      setError(null);
      setRequestState(state === 'outdated' ? 'outdated' : 'cancelled');
    }
    return true;
  }, []);

  const submitReview = useCallback(async (code, language, requestId, isCurrent = () => true) => {
    // A newer explicit submission supersedes the old transport immediately.
    const currentReqId = requestId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString());
    const controller = new AbortController();
    requestGateRef.current.begin(currentReqId, controller);
    if (mountedRef.current) {
      setLoading(true);
      setError(null);
      setRequestState('analyzing');
    }

    try {
      const response = await api.post('/api/review', {
        code, language, requestId: currentReqId,
      }, { signal: controller.signal });

      if (!requestGateRef.current.isActive(currentReqId) || controller.signal.aborted || !isCurrent()) {
        if (requestGateRef.current.isActive(currentReqId) && mountedRef.current) setRequestState('outdated');
        return null;
      }
      if (mountedRef.current) {
        setReview(response.data);
        setRequestState('completed');
      }
      return response.data;
    } catch (err) {
      if (!requestGateRef.current.isActive(currentReqId) || !mountedRef.current) return null;
      if (controller.signal.aborted || err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') {
        setRequestState('cancelled');
        return null;
      }
      const classified = requestError(err);
      setError(classified);
      setRequestState('failed');
      return null;
    } finally {
      if (requestGateRef.current.finish(currentReqId)) {
        if (mountedRef.current) setLoading(false);
      }
    }
  }, []);

  const clearReview = useCallback(() => {
    requestGateRef.current.cancel();
    if (mountedRef.current) {
      setReview(null);
      setError(null);
      setLoading(false);
      setRequestState('idle');
    }
  }, []);

  return { review, loading, error, requestState, submitReview, cancelReview, clearReview };
};

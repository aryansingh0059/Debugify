import { useState, useRef } from 'react';
import api from '../api/axios';

/**
 * Custom hook for handling code review submissions with race-condition protection.
 */
export const useCodeReview = () => {
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const activeRequestIdRef = useRef(null);

  /**
   * Submits code to the backend for AI review.
   */
  const submitReview = async (code, language, requestId) => {
    const currentReqId = requestId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString());
    activeRequestIdRef.current = currentReqId;

    setLoading(true);
    setError(null);

    try {
      const response = await api.post('/api/review', {
        code,
        language,
        requestId: currentReqId,
      });

      // Ignore response if a newer request was dispatched while this was in-flight
      if (activeRequestIdRef.current === currentReqId) {
        setReview(response.data);
        return response.data;
      }
      return null;
    } catch (err) {
      if (activeRequestIdRef.current === currentReqId) {
        console.error('[CodeReview Hook Error]:', err);
        setError(err.response?.data?.error || 'Something went wrong during analysis. Please try again.');
      }
      return null;
    } finally {
      if (activeRequestIdRef.current === currentReqId) {
        setLoading(false);
      }
    }
  };

  const clearReview = () => {
    activeRequestIdRef.current = null;
    setReview(null);
    setError(null);
  };

  return {
    review,
    loading,
    error,
    submitReview,
    clearReview,
  };
};

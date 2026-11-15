import { useEffect, useState } from 'react';
import { getAcademicTerms } from '../../services/academicTermService.js';
import { describeStudentError } from './studentScheduleErrors.js';
import { validateAcademicTermList } from './academicTermPayload.js';

export function useAcademicTerms() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading', terms: [], error: '' });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading', terms: [], error: '' });
    getAcademicTerms({ signal: controller.signal })
      .then(terms => {
        const validTerms = validateAcademicTermList(terms);
        if (!controller.signal.aborted) {
          setState({ status: 'success', terms: validTerms, error: '' });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', terms: [], error: error?.message?.startsWith('Academic-term response')
            ? 'We received invalid academic-term data. Please retry or contact support if this continues.'
            : describeStudentError(error, 'term lookup') });
        }
      });
    return () => controller.abort();
  }, [attempt]);

  return { ...state, retry: () => setAttempt(value => value + 1) };
}

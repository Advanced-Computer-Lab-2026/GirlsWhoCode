import { useEffect, useState } from 'react';
import { getAcademicTerms } from '../../services/academicTermService.js';

export function useAcademicTerms() {
  const [state, setState] = useState({
    status: 'loading',
    terms: [],
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();

    getAcademicTerms({ signal: controller.signal })
      .then((terms) => {
        if (!controller.signal.aborted) {
          setState({ status: 'success', terms, error: '' });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({
            status: 'error',
            terms: [],
            error: error.message || 'Academic terms could not be loaded.',
          });
        }
      });

    return () => controller.abort();
  }, []);

  return state;
}
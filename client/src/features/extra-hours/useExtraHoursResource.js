import { useEffect, useState } from 'react';
import { errorMessage } from './presentation.js';

export function useExtraHoursResource(loader, { keepPreviousData = false } = {}) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loader(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ loader, attempt, data, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ loader, attempt, data: null, error: errorMessage(error), errorCode: error?.response?.data?.error?.code });
    });
    return () => controller.abort();
  }, [loader, attempt]);
  const sameRequest = result?.loader === loader;
  const current = sameRequest && result?.attempt === attempt;
  // A background retry must not unmount the drawer or reset its local step state.
  // Never retain data for a different request/loader.
  const retained = keepPreviousData && sameRequest && result?.data != null;
  return {
    data: current || retained ? result?.data : null,
    error: current ? result.error : '',
    errorCode: current ? result.errorCode : undefined,
    loading: !current && !retained,
    refreshing: !current && retained,
    retry: () => setAttempt(value => value + 1),
  };
}

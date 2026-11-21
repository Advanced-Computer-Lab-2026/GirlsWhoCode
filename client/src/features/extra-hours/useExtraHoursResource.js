import { useEffect, useState } from 'react';
import { errorMessage } from './presentation.js';

export function useExtraHoursResource(loader) {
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
  const current = result?.loader === loader && result?.attempt === attempt;
  return { data: current ? result.data : null, error: current ? result.error : '', errorCode: current ? result.errorCode : undefined, loading: !current, retry: () => setAttempt(value => value + 1) };
}

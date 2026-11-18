import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { safeDirectoryReturn } from './coordinatorNavigation.js';

export function useCoordinatorReturn(studentId) {
  const location = useLocation();
  const { user } = useAuth();
  const supplied = new URLSearchParams(location.search).get('returnTo');
  // Store navigation only, scoped to this account and tab. This also supports
  // existing destination pages whose older Back links omit query parameters.
  const key = `coordinator-return:${user?.gucEmail ?? ''}:${studentId}`;
  let saved;
  try { saved = sessionStorage.getItem(key); } catch { /* Storage may be disabled. */ }
  const returnTo = safeDirectoryReturn(supplied ?? saved);
  useEffect(() => {
    if (!supplied) return;
    try { sessionStorage.setItem(key, returnTo); } catch { /* URL context still works. */ }
  }, [key, returnTo, supplied]);
  return { returnTo, returnState: location.state };
}

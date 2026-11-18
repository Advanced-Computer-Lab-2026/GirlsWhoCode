import { useLocation } from 'react-router-dom';
import { safePendingWorkReturn } from './coordinatorNavigation.js';

export function usePendingWorkReturn() {
  const { search } = useLocation();
  return safePendingWorkReturn(new URLSearchParams(search).get('pendingWorkReturnTo'));
}

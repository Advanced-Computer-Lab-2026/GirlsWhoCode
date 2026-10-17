import { useEffect, useState } from 'react';
import { getOfferingCourses, getOfferingTerms, getOfferingInstructors } from '@/api/courseOfferingsApi';

const initial = () => Object.fromEntries(['courses', 'terms', 'instructors'].map(key => [key, { status: 'loading', values: [], error: null }]));
export function useOfferingLookups({ instructorsOnly = false } = {}) {
  const [state, setState] = useState(initial);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    for (const [key, load] of Object.entries({ courses: getOfferingCourses, terms: getOfferingTerms, instructors: getOfferingInstructors })) {
      if (instructorsOnly && key !== 'instructors') continue;
      load({ signal: controller.signal }).then(values => {
        if (!controller.signal.aborted) setState(current => ({ ...current, [key]: { status: 'success', values, error: null } }));
      }).catch(error => {
        if (!controller.signal.aborted) setState(current => ({ ...current, [key]: { status: 'error', values: [], error } }));
      });
    }
    return () => controller.abort();
  }, [revision, instructorsOnly]);
  return { ...state, retry() { setState(initial()); setRevision(value => value + 1); } };
}

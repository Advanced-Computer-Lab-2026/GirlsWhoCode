/**
 * Advisor directory ownership is one UI filter, backed by the existing
 * `scope` and `advisorId` API query parameters.
 */
export function toAdvisorView(criteria = {}) {
  if (criteria.scope === 'mine') return 'mine';
  return criteria.advisorId ? `advisor:${criteria.advisorId}` : ''; 
}

export function fromAdvisorView(value) {
  if (value === 'mine') return { scope: 'mine', advisorId: '' };
  if (typeof value === 'string' && /^advisor:[a-f\d]{24}$/i.test(value)) {
    return { scope: 'all', advisorId: value.slice('advisor:'.length) };
  }
  return { scope: 'all', advisorId: '' };
}

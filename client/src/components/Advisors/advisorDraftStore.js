const draftStore = {
  add: {
    gucEmail: '',
    advisor: null,
    error: '',
    success: '',
  },
  remove: {
    gucEmail: '',
    advisor: null,
    error: '',
    success: '',
  },
  assign: {
    studentGucEmail: '',
    advisorGucEmail: '',
    result: null,
    error: '',
  },
};

export function getAdvisorDraft(key) {
  return draftStore[key] || {};
}

export function setAdvisorDraft(key, patch) {
  if (draftStore[key]) {
    draftStore[key] = { ...draftStore[key], ...patch };
  }
}

export function clearAdvisorDraft(key) {
  if (key === 'add') {
    draftStore.add = { gucEmail: '', advisor: null, error: '', success: '' };
  } else if (key === 'remove') {
    draftStore.remove = { gucEmail: '', advisor: null, error: '', success: '' };
  } else if (key === 'assign') {
    draftStore.assign = { studentGucEmail: '', advisorGucEmail: '', result: null, error: '' };
  }
}

const filterNames = ['advisorId', 'major', 'advisingReason', 'workflowStatus', 'pendingRequestType'];

export function createDirectoryState() {
    return {
        searchInput: '',
        criteria: { scope: 'all', search: '', advisorId: '', major: '', advisingReason: '', workflowStatus: '', pendingRequestType: '', sort: 'student-number', page: 1, pageSize: 10 },
        selectedStudentId: null,
    };
}

// UI state only. Student records stay with the eventual resource hook.
export function directoryReducer(state, action) {
    switch (action.type) {
        case 'searchEdited':
            return { ...state, searchInput: action.value };
        case 'searchApplied': {
            const search = state.searchInput.trim();
            return { ...state, searchInput: search, criteria: { ...state.criteria, search, page: 1 } };
        }
        case 'searchCleared':
            return { ...state, searchInput: '', criteria: { ...state.criteria, search: '', page: 1 } };
        case 'filterChanged':
            if (!filterNames.includes(action.name) || typeof action.value !== 'string') return state;
            return { ...state, criteria: { ...state.criteria, [action.name]: action.value, page: 1 } };
        case 'filtersApplied': {
            const nextFilters = action.filters;
            if (!nextFilters || typeof nextFilters !== 'object' || Array.isArray(nextFilters)) return state;
            if (Object.keys(nextFilters).some((name) =>
                !(filterNames.includes(name) || name === 'scope') || typeof nextFilters[name] !== 'string'
            )) return state;
            if (nextFilters.scope !== undefined && !['mine', 'all'].includes(nextFilters.scope)) return state;
            const criteria = { ...state.criteria, ...nextFilters, page: 1 };
            if (criteria.scope === 'mine') criteria.advisorId = '';
            return { ...state, criteria };
        }
        case 'scopeChanged':
            if (!['mine', 'all'].includes(action.value)) return state;
            return { ...state, criteria: { ...state.criteria, scope: action.value, advisorId: '', page: 1 } };
        case 'sortChanged':
            if (!['student-number', 'name-asc', 'name-desc'].includes(action.value)) return state;
            return { ...state, criteria: { ...state.criteria, sort: action.value, page: 1 } };
        case 'criteriaCleared':
            return { ...state, searchInput: '', criteria: { ...createDirectoryState().criteria, scope: 'all', pageSize: state.criteria.pageSize } };
        case 'pageChanged':
            if (!Number.isSafeInteger(action.page) || action.page < 1) return state;
            return { ...state, criteria: { ...state.criteria, page: action.page } };
        case 'studentSelected':
            if (typeof action.id !== 'string' || !action.id) return state;
            return { ...state, selectedStudentId: action.id };
        case 'returnedToDirectory':
            return { ...state, selectedStudentId: null };
        default:
            return state;
    }
}

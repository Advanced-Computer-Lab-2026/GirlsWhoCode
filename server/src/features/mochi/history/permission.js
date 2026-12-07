// Dispatch by resource, never fall back after a denied action check.
export function createHistoryPermissionCheck({ actionResource, revalidateAction, revalidateRead }) {
    return async input => {
        try {
            const resource = input?.reference?.resource;
            if (typeof resource !== 'string' || !resource) return false;
            const check = resource === actionResource ? revalidateAction : revalidateRead;
            return (await check?.(input)) === true;
        } catch {
            return false;
        }
    };
}

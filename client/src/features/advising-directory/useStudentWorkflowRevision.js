import { useEffect, useState } from 'react';
import { studentWorkflowUpdatedEvent } from '../../api/studentWorkflowUpdates.js';

export function useStudentWorkflowRevision() {
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        function refresh() {
            if (document.visibilityState === 'visible') {
                setRevision((current) => current + 1);
            }
        }

        function refreshRestoredPage(event) {
            if (event.persisted) refresh();
        }

        window.addEventListener(studentWorkflowUpdatedEvent, refresh);
        window.addEventListener('focus', refresh);
        window.addEventListener('pageshow', refreshRestoredPage);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.removeEventListener(studentWorkflowUpdatedEvent, refresh);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('pageshow', refreshRestoredPage);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    return revision;
}

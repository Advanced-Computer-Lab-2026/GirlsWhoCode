import { boundActionUpdate, previewForRole } from './actionPreviewData.js';

const initial = { proposal: null, current: null, phase: 'idle', pastExpiry: false, busy: false };
const finalStatuses = {
    confirm: ['SUCCEEDED', 'FAILED', 'EXPIRED'],
    cancel: ['CANCELLED', 'EXPIRED'],
};

export function createActionState({
    mutate, role, chatScope, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout,
} = {}) {
    let state = initial;
    let active;
    let timer;
    const listeners = new Set();
    const seen = new Set();

    function update(changes) {
        state = { ...state, ...changes };
        listeners.forEach(listener => listener());
    }

    function clearExpiry() {
        if (timer !== undefined) clearTimer(timer);
        timer = undefined;
    }

    function leaveConversation() {
        const previous = active;
        active = undefined;
        clearExpiry();
        previous?.abort();
        update(initial);
    }

    return {
        getSnapshot: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        leaveConversation,
        reset() {
            seen.clear();
            leaveConversation();
        },
        receiveFreshReply({ conversationId, message }) {
            if (!mutate || state.busy || chatScope().conversationId !== conversationId
                || message?.role !== 'assistant') return;
            const action = previewForRole(message.pendingAction, role);
            // A repeated reply must not erase a verified result or permit a retry.
            if (!action || action.status !== 'PENDING' || seen.has(action.id)) return;
            seen.add(action.id);
            clearExpiry();
            const proposal = { conversationId, messageId: message.id, action };
            const remaining = Date.parse(action.expiresAt) - now();
            update({ ...initial, proposal, current: action, pastExpiry: remaining <= 0 });
            if (remaining > 0) {
                timer = setTimer(() => {
                    timer = undefined;
                    if (state.proposal === proposal) update({ pastExpiry: true });
                }, remaining);
            }
        },
        async operate(operation, { conversationId, messageId, actionId }) {
            const allowed = Object.hasOwn(finalStatuses, operation) ? finalStatuses[operation] : null;
            const { proposal, phase, busy, current } = state;
            const scope = chatScope();
            if (!allowed || !mutate || !proposal || phase !== 'idle' || busy || current?.status !== 'PENDING'
                || scope.accessDenied || scope.pending || scope.sending || scope.conversationLoading || scope.conversationId !== conversationId
                || proposal.conversationId !== conversationId || proposal.messageId !== messageId
                || proposal.action.id !== actionId) return false;
            if (state.pastExpiry || now() >= Date.parse(current.expiresAt)) {
                clearExpiry();
                update({ pastExpiry: true });
                return false;
            }

            const controller = new AbortController();
            active = controller;
            update({ phase: operation === 'confirm' ? 'confirming' : 'cancelling', busy: true });
            const stillCurrent = () => active === controller && chatScope().conversationId === conversationId;
            try {
                const reply = await mutate(operation, conversationId, actionId, {
                    signal: controller.signal,
                    onProgress(updateResponse) {
                        if (!stillCurrent() || operation !== 'confirm') return;
                        const verified = boundActionUpdate(updateResponse, conversationId, proposal.action);
                        if ((verified?.status === 'REVALIDATING' && state.current.status === 'PENDING')
                            || (verified?.status === 'EXECUTING' && ['PENDING', 'REVALIDATING'].includes(state.current.status))) {
                            update({ current: verified });
                        }
                    },
                });
                if (!stillCurrent()) return false;
                const verified = boundActionUpdate(reply, conversationId, proposal.action);
                if (!verified || !allowed.includes(verified.status)) {
                    update({ phase: 'unknown' });
                    return false;
                }
                update({ current: verified, phase: 'idle' });
                return true;
            } catch (error) {
                if (stillCurrent()) {
                    const status = error?.response?.status;
                    const code = error?.response?.data?.error?.code ?? error?.code;
                    if (code === 'ACTION_EXPIRED') {
                        update({ current: { ...proposal.action, status: 'EXPIRED' }, phase: 'idle', pastExpiry: true });
                    } else if ([401, 403, 404].includes(status)) {
                        update({ phase: 'unavailable' });
                    } else {
                        update({ phase: code === 'ACTION_CONFLICT' && status !== 503 ? 'conflict' : 'unknown' });
                    }
                }
                return false;
            } finally {
                if (active === controller) {
                    active = undefined;
                    clearExpiry();
                    update({ busy: false });
                }
            }
        },
    };
}

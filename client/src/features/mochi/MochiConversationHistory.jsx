import { Pin, PinOff } from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';

const cairoTime = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
});

export default function MochiConversationHistory({ state, onSelect, onLoad, onMore, onTogglePin }) {
    const { conversations, pinnedIds, conversationId, historyLoading, historyError, nextCursor } = state;
    const pins = new Set(pinnedIds);
    const pinned = conversations.filter(row => pins.has(row.id));
    const recent = conversations.filter(row => !pins.has(row.id));

    function renderConversation(conversation) {
        const isPinned = pins.has(conversation.id);
        const PinIcon = isPinned ? PinOff : Pin;
        const action = isPinned ? 'Unpin conversation' : 'Pin conversation';
        return (
            <li key={conversation.id} className="mochi-history-row">
                <Button
                    type="button"
                    variant="ghost"
                    className="mochi-copilot-history-entry"
                    aria-current={conversation.id === conversationId ? 'true' : undefined}
                    onClick={() => onSelect(conversation.id)}
                >
                    <span className="mochi-history-title">{conversation.title}</span>
                    <time dateTime={conversation.updatedAt}>{cairoTime.format(new Date(conversation.updatedAt))}</time>
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="mochi-history-pin"
                    aria-label={`${action}: ${conversation.title}`}
                    title={action}
                    onClick={() => onTogglePin(conversation.id)}
                >
                    <PinIcon aria-hidden="true" />
                </Button>
            </li>
        );
    }

    return (
        <section className="mochi-copilot-history" aria-label="Conversation history">
            {pinned.length > 0 && (
                <section className="mochi-history-pinned" aria-label="Pinned">
                    <h2>Pinned</h2>
                    <ul>{pinned.map(renderConversation)}</ul>
                </section>
            )}
            <h2>Recent Chats</h2>
            {historyLoading && <p role="status">Loading conversations…</p>}
            {historyError && (
                <div>
                    <p role="alert">{historyError}</p>
                    <Button type="button" variant="outline" size="sm" onClick={onLoad}>Retry</Button>
                </div>
            )}
            {!historyLoading && !historyError && !conversations.length && <p>No conversations yet.</p>}
            <ul>{recent.map(renderConversation)}</ul>
            {nextCursor && (
                <Button type="button" variant="outline" size="sm" disabled={historyLoading} onClick={onMore}>
                    Load more
                </Button>
            )}
        </section>
    );
}

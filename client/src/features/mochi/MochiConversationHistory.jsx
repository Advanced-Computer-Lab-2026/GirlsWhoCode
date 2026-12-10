import { Button } from '../../components/ui/button.jsx';

const cairoTime = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
});

export default function MochiConversationHistory({ state, onSelect, onLoad, onMore }) {
    const { conversations, conversationId, historyLoading, historyError, nextCursor } = state;
    return (
        <section className="mochi-copilot-history" aria-label="Conversation history">
            <h2>Recent chats</h2>
            {historyLoading && <p role="status">Loading conversations…</p>}
            {historyError && (
                <div>
                    <p role="alert">{historyError}</p>
                    <Button type="button" variant="outline" size="sm" onClick={onLoad}>Retry</Button>
                </div>
            )}
            {!historyLoading && !historyError && !conversations.length && <p>No conversations yet.</p>}
            <ul>
                {conversations.map(conversation => (
                    <li key={conversation.id}>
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
                    </li>
                ))}
            </ul>
            {nextCursor && (
                <Button type="button" variant="outline" size="sm" disabled={historyLoading} onClick={onMore}>
                    Load more
                </Button>
            )}
        </section>
    );
}

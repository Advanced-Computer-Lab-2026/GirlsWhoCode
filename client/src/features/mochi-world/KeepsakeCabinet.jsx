import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Lock, Sparkles } from 'lucide-react';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';
import { Button } from '../../components/ui/button.jsx';
import { itemLabel as label, keepsakeCategories as categories } from './keepsakeCategories.jsx';
import MochiSkeleton from './MochiSkeleton.jsx';

export default function KeepsakeCabinet({ data, onChange, onNavigate, onRetry }) {
    const [categoryId, setCategoryId] = useState('clothing');
    const [selectedId, setSelectedId] = useState(null);
    const [busy, setBusy] = useState(false);
    if (!data) return <MochiSkeleton variant="lines" label="Loading your collection" />;
    if (data.error) return <div className="mochi-empty mochi-keepsakes-error" role="alert"><p>{data.error}</p>{onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>}</div>;

    const { companion, room } = data;
    const groups = categories(companion, room);
    const group = groups.find(g => g.id === categoryId) ?? groups[0];
    const item = group.items.find(i => i.id === selectedId) ?? group.items[0];
    const next = companion.progress.next;

    const save = async patch => {
        setBusy(true);
        try {
            const updated = await mochiWorldApi.updateCompanion({ expectedVersion: companion.version, ...patch });
            onChange({ ...data, companion: updated });
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.companion;
            if (latest) onChange({ ...data, companion: latest });
            toast.error(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const fresh = new Set((data.fresh ?? []).map(entry => entry.id));
    const owned = group.items.filter(i => i.owned).length;
    const STATUS = { Locked: 'locked', Wearing: 'active', 'In your room': 'active' };
    return (
        <div className="mochi-cabinet">
            <div className="mochi-cabinet__bar">
                <div className="mochi-cabinet__categories" role="group" aria-label="Collection categories">
                    {groups.map(g => (
                        <button key={g.id} type="button" aria-pressed={g.id === group.id} onClick={() => { setCategoryId(g.id); setSelectedId(null); }}>
                            <span>{g.title}</span><small>{g.items.filter(i => i.owned).length} / {g.items.length}</small>
                        </button>
                    ))}
                </div>
                <p className="mochi-cabinet__progress">
                    <strong>{companion.progress.unlocked} / {companion.progress.total}</strong> discoveries
                    <span>{next ? `· Next: ${label(next.name)} at ${next.pointsRequired} points (${next.pointsToGo} to go)` : '· Collection complete'}</span>
                </p>
            </div>
            {fresh.size > 0 && <p className="mochi-cabinet__fresh" role="status"><Sparkles aria-hidden="true" /> New since your last visit: {(data.fresh ?? []).map(entry => label(entry.name)).join(', ')}</p>}
            <div className="mochi-cabinet__body">
                <div className="mochi-cabinet__case">
                    <ul className="mochi-cabinet__shelf" data-count={group.items.length} aria-label={`${group.title}: ${owned} of ${group.items.length} owned`}>
                        {group.items.map(i => (
                            <li key={i.id}>
                                <button type="button" className="mochi-cabinet__slot" data-owned={i.owned} data-state={STATUS[i.state]} data-new={fresh.has(i.id) || undefined}
                                    aria-pressed={i.id === item?.id} aria-label={`${i.name}, ${i.state === 'Locked' ? `locked. ${i.detail}` : i.state}${fresh.has(i.id) ? ', newly unlocked' : ''}`} onClick={() => setSelectedId(i.id)}>
                                    <span className="mochi-cabinet__art">{i.art}{!i.owned && <Lock className="mochi-cabinet__lock" aria-hidden="true" />}</span>
                                    <span className="mochi-cabinet__label">
                                        <span className="mochi-cabinet__name">{i.name}</span>
                                        <span className="mochi-cabinet__state">{fresh.has(i.id) ? 'New' : i.state}</span>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
                {item && <section className="mochi-cabinet__detail" data-state={STATUS[item.state] ?? 'owned'} aria-live="polite" aria-label="Selected item">
                    <div className="mochi-cabinet__preview" data-owned={item.owned}>{item.preview}</div>
                    <h3>{item.name}</h3>
                    <p className="mochi-cabinet__status">{item.owned ? <Check aria-hidden="true" /> : <Lock aria-hidden="true" />}{item.state === 'Locked' ? 'Locked' : item.state}{fresh.has(item.id) ? ' · New' : ''}</p>
                    <p className="mochi-muted">{item.detail}</p>
                    {item.action && <Button disabled={busy} onClick={() => save(item.action.patch)}>{item.action.text}</Button>}
                    {item.room && onNavigate && <Button variant="outline" onClick={() => onNavigate('home')}>{item.room.text}</Button>}
                    {!item.owned && <p className="mochi-cabinet__hint">Focus sessions at the Study desk earn study points. Games never do.</p>}
                </section>}
            </div>
        </div>
    );
}

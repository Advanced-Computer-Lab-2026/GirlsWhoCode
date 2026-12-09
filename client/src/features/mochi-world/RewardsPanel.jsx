import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';

const label = value => value.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());

// Owned and locked rewards across every category, plus progress to the next unlock.
// Provisional, functional UI.
export default function RewardsPanel({ refreshKey }) {
    const [data, setData] = useState(null);

    useEffect(() => {
        let live = true;
        mochiWorldApi.claimRewards().catch(() => {})
            .finally(() => Promise.all([mochiWorldApi.companion(), mochiWorldApi.room()]).then(([companion, room]) => {
                if (live) setData({ companion, room });
            }, error => toast.error(errorMessage(error, 'Could not load your rewards.'))));
        return () => { live = false; };
    }, [refreshKey]);

    if (!data) return <Card><CardContent><p className="text-sm text-muted-foreground">Loading your rewards…</p></CardContent></Card>;
    const { companion, room } = data;
    const { next, unlocked, total } = companion.progress;
    const status = (owned, pointsRequired) => (owned ? 'Owned' : `${Math.max(0, pointsRequired - companion.points)} points to go`);
    const groups = [
        ['Clothing', companion.inventory.map(i => ({ id: i.id, name: `${i.name} (${label(i.slot)})`, text: status(i.unlocked, i.pointsRequired) }))],
        ['Skins', companion.skins.map(s => ({ id: `${s.trait}:${s.value}`, name: `${label(s.value)} ${s.trait}`, text: status(s.unlocked, s.pointsRequired) }))],
        ['Food', companion.food.map(f => ({ id: f.id, name: f.name, text: f.unlocked ? `${f.quantity} in your inventory` : status(false, f.pointsRequired) }))],
        ['Furniture', room.furniture.map(f => ({ id: f.id, name: f.name, text: f.owned ? (f.placed ? 'Owned · in your room' : 'Owned') : status(false, f.pointsRequired) }))],
    ];
    const span = next ? next.pointsRequired - next.fromPoints : 1;
    const done = next ? Math.min(span, Math.max(0, companion.points - next.fromPoints)) : 1;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Rewards and milestones</CardTitle>
                <CardDescription>{companion.points} study points · {unlocked} of {total} rewards unlocked. Relaxation games never earn rewards.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {next ? (
                    <div className="space-y-1 text-sm">
                        <p>Next unlock: <span className="font-medium">{label(next.name)}</span> ({next.kind}) at {next.pointsRequired} points, {next.pointsToGo} to go.</p>
                        <progress className="h-2 w-full" max={span} value={done} aria-label="Progress to next unlock" />
                    </div>
                ) : <p className="text-sm">You have unlocked every reward.</p>}
                {groups.map(([title, rows]) => (
                    <div key={title} className="space-y-2">
                        <p className="text-sm font-medium">{title}</p>
                        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {rows.map(row => (
                                <li key={row.id} className="rounded-lg border p-2 text-sm">
                                    <span className="font-medium">{row.name}</span>
                                    <span className="block text-muted-foreground">{row.text}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
}

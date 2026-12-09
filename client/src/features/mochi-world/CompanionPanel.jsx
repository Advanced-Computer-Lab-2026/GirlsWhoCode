import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { Input } from '../../components/ui/input.jsx';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';

const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';
const label = value => value.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());

export default function CompanionPanel({ refreshKey, onRewardsClaimed }) {
    const [companion, setCompanion] = useState(null);
    const [options, setOptions] = useState(null);
    const [blocks, setBlocks] = useState([]);
    const [name, setName] = useState('');
    const [tick, setTick] = useState(0);
    const reload = () => setTick(t => t + 1);

    useEffect(() => {
        let live = true;
        // Claiming first means rewards from finished sessions appear automatically.
        mochiWorldApi.claimRewards().then(claim => {
            // New grants change ownership elsewhere too (room furniture), so let the page refresh.
            if (claim.granted > 0) onRewardsClaimed?.();
            // Toasts are global, so show them even if this effect was superseded: the claim itself succeeded.
            if (claim.newlyUnlocked.length) toast.success(`Unlocked: ${claim.newlyUnlocked.map(i => i.name).join(', ')}`);
            if (claim.foodGained?.length) toast.success(`Food earned: ${claim.foodGained.map(f => `${f.quantity} × ${f.name}`).join(', ')}`);
        }).catch(() => {}).finally(() => Promise.all([mochiWorldApi.companion(), mochiWorldApi.companionOptions(), mochiWorldApi.blocks()])
            .then(([c, o, b]) => {
                if (!live) return;
                setCompanion(c);
                setOptions(o);
                setBlocks(b);
                setName(c.name);
            }, error => toast.error(errorMessage(error, 'Could not load your companion.'))));
        return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onRewardsClaimed is a stable callback
    }, [refreshKey, tick]);

    const save = async patch => {
        try {
            const next = await mochiWorldApi.updateCompanion({ expectedVersion: companion.version, ...patch });
            setCompanion(next);
            setName(next.name);
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.companion;
            if (latest) setCompanion(latest);
            toast.error(errorMessage(error));
        }
    };
    const feed = async item => {
        try {
            const next = await mochiWorldApi.feedCompanion({ itemId: item.id, expectedVersion: companion.version });
            setCompanion(next);
            toast.success(`${next.name} enjoyed the ${item.name.toLowerCase()}.`);
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.companion;
            if (latest) setCompanion(latest);
            toast.error(errorMessage(error));
        }
    };
    const unblock = async id => {
        try {
            await mochiWorldApi.unblock(id);
            reload();
        } catch (error) {
            toast.error(errorMessage(error));
        }
    };

    if (!companion || !options) return <Card><CardContent><p className="text-sm text-muted-foreground">Loading your companion…</p></CardContent></Card>;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Your companion</CardTitle>
                <CardDescription>Earn points and food by completing focus sessions of 15 minutes or more. Points never go down. See every reward in My progress.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); save({ name }); }}>
                    <label className="grid gap-1 text-sm">
                        Name
                        <Input maxLength={24} value={name} onChange={e => setName(e.target.value)} />
                    </label>
                    <Button type="submit" disabled={name.trim() === companion.name}>Save name</Button>
                </form>
                <div className="flex flex-wrap gap-4">
                    {Object.entries(options.appearance).map(([trait, values]) => (
                        <label key={trait} className="grid gap-1 text-sm">
                            {label(trait)}
                            <select className={selectClass} value={companion.appearance[trait]}
                                onChange={e => save({ appearance: { [trait]: e.target.value } })}>
                                {values.map(v => {
                                    const skin = companion.skins.find(s => s.trait === trait && s.value === v);
                                    const locked = skin && !skin.unlocked && companion.appearance[trait] !== v;
                                    return <option key={v} value={v} disabled={locked}>{label(v)}{locked ? ` (${skin.pointsRequired} points)` : ''}</option>;
                                })}
                            </select>
                        </label>
                    ))}
                    {options.slots.map(slot => (
                        <label key={slot} className="grid gap-1 text-sm">
                            {label(slot)}
                            <select className={selectClass} value={companion.equipped[slot] ?? ''}
                                onChange={e => save({ equipped: { [slot]: e.target.value || null } })}>
                                <option value="">Nothing</option>
                                {companion.inventory.filter(i => i.slot === slot && i.unlocked)
                                    .map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                            </select>
                        </label>
                    ))}
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Feed {companion.name}</p>
                    <p className="text-sm text-muted-foreground">
                        Each completed focus session gives you food. Feeding is optional; {companion.name} never goes hungry.
                        {companion.fed.lastItemId && ` Last treat: ${companion.food.find(f => f.id === companion.fed.lastItemId)?.name ?? 'food'}.`}
                    </p>
                    <ul className="grid gap-2 sm:grid-cols-3">
                        {companion.food.map(item => (
                            <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm">
                                <span>
                                    <span className="font-medium">{item.name}</span>
                                    <span className="block text-muted-foreground">
                                        {item.unlocked ? `You have ${item.quantity}` : `Unlocks at ${item.pointsRequired} points`}
                                    </span>
                                </span>
                                <Button size="sm" variant="outline" disabled={item.quantity < 1} onClick={() => feed(item)}
                                    aria-label={`Feed ${item.name}`}>Feed</Button>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="space-y-2">
                    <p className="text-sm font-medium">Blocked students</p>
                    {blocks.length === 0 ? <p className="text-sm text-muted-foreground">You have not blocked anyone.</p> : (
                        <ul className="divide-y rounded-lg border">
                            {blocks.map(b => (
                                <li key={b.id} className="flex items-center justify-between p-2 text-sm">
                                    <span>{b.name}</span>
                                    <Button size="sm" variant="ghost" onClick={() => unblock(b.id)}>Unblock</Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

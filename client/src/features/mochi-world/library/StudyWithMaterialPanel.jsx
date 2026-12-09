import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.jsx';
import MaterialViewer from './MaterialViewer.jsx';
import { useMaterialList, useOpenMaterial } from './useMaterial.js';

const selectClass = 'h-8 rounded-lg border bg-background px-2 text-sm';

// Sits under the focus timer so saved materials can be reviewed mid-session.
export default function StudyWithMaterialPanel({ onOpenLibrary }) {
    const { items, loaded } = useMaterialList(0);
    const { material, open, generate, generating } = useOpenMaterial();
    if (loaded && items.length === 0) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Study with your materials</CardTitle>
                    <CardDescription>
                        Add notes in the <button type="button" className="underline" onClick={onOpenLibrary}>learning library</button> to review
                        summaries, flashcards and practice questions here during a focus session.
                    </CardDescription>
                </CardHeader>
            </Card>
        );
    }
    return (
        <Card>
            <CardHeader>
                <CardTitle>Study with your materials</CardTitle>
                <CardDescription>Review your saved study aids while your focus timer runs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <label className="grid max-w-md gap-1 text-sm">
                    Material
                    <select className={selectClass} value={material?.id ?? ''} onChange={e => open(e.target.value)}>
                        <option value="">Choose a material…</option>
                        {items.map(item => <option key={item.id} value={item.id}>{item.title} · {item.courseCode ?? 'General study'}</option>)}
                    </select>
                </label>
                {material && <MaterialViewer key={material.id} material={material} onGenerate={generate} generating={generating} />}
            </CardContent>
        </Card>
    );
}

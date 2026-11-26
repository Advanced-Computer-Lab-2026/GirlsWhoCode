import { Trash2 } from 'lucide-react';
import { Button } from '../ui/button.jsx';

export function TableDeleteButton({ label, disabled, onDelete }) {
  return (
    <span className="inline-flex" onClick={(event) => event.stopPropagation()}>
      <Button type="button" variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        aria-label={label} title={label} disabled={disabled}
        onClick={(event) => { event.stopPropagation(); onDelete(); }}>
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </span>
  );
}

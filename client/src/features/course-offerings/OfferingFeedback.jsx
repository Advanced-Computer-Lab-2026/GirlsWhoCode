import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';

const styles = {
  success: 'border-green-600/30 bg-green-600/5 text-green-800 dark:text-green-300',
  warning: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  info: 'border-border bg-muted text-foreground',
};
export function OfferingFeedback({ kind = 'info', children }) {
  const Icon = kind === 'success' ? CheckCircle2 : kind === 'warning' ? TriangleAlert : Info;
  return <div role="status" className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${styles[kind]}`}>
    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><div className="min-w-0 space-y-2">{children}</div>
  </div>;
}

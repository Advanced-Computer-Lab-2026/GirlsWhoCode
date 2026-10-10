import { UserX, Mail, CheckCircle2 } from 'lucide-react';
import { Card, CardContent } from '../ui/card.jsx';
import { Badge } from '../ui/badge.jsx';

export function RemoveAdvisorResult({ advisor }) {
  if (!advisor) {
    return null;
  }

  const initials = advisor.fullName
    ? advisor.fullName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase()
    : 'AD';

  return (
    <Card className="mt-6 border-border bg-card">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive font-bold text-base shadow-xs">
            {initials}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-foreground truncate">
                {advisor.fullName}
              </h3>
              <Badge variant="destructive" className="gap-1 text-xs">
                <UserX className="size-3" />
                Deactivated from Committee
              </Badge>
            </div>

            {advisor.gucEmail && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                <Mail className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{advisor.gucEmail}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <CheckCircle2 className="size-4 shrink-0 text-foreground" />
          <span>
            Advisor privileges revoked. An automated departure email notification has been dispatched.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
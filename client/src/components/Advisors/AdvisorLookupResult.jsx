import { UserCheck, Mail } from 'lucide-react';
import { Card, CardContent } from '../ui/card.jsx';
import { Badge } from '../ui/badge.jsx';

export function AdvisorLookupResult({ advisor }) {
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
      <CardContent className="flex items-center gap-4 p-5">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary font-bold text-base shadow-xs">
          {initials}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-foreground truncate">
              {advisor.fullName}
            </h3>
            <Badge variant="secondary" className="gap-1 text-xs">
              <UserCheck className="size-3 text-muted-foreground" />
              Eligible Advisor
            </Badge>
          </div>

          {advisor.gucEmail && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
              <Mail className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{advisor.gucEmail}</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
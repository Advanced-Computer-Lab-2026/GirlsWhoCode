import { Mail, UserCheck, ShieldCheck, GraduationCap, Info } from 'lucide-react';
import { Card, CardHeader, CardContent } from '../ui/card.jsx';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';

export function MyAssignedAdvisorCard({ advisor }) {
  if (!advisor) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="flex flex-col items-center justify-center p-10 text-center space-y-4">
          <div className="flex size-14 items-center justify-center rounded-2xl border border-border bg-muted text-muted-foreground shadow-xs">
            <Info className="size-6" />
          </div>

          <div className="space-y-1.5 max-w-md">
            <h3 className="text-lg font-semibold text-foreground">
              No Academic Advisor Assigned Yet
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              You are currently not paired with an academic advisor. The advising coordinator will assign an advisor to your profile shortly.
            </p>
          </div>
        </CardContent>
      </Card>
    );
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
    <Card className="border-border bg-card overflow-hidden">
      <CardHeader className="border-b border-border bg-muted/20 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary font-bold text-lg shadow-xs">
              {initials}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  {advisor.fullName}
                </h2>
                <Badge variant="secondary" className="gap-1 text-xs font-medium">
                  <UserCheck className="size-3 text-muted-foreground" />
                  Active Academic Advisor
                </Badge>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                <Mail className="size-3.5 shrink-0 text-muted-foreground" />
                <span>{advisor.gucEmail}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:self-center">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                window.location.href = `mailto:${advisor.gucEmail}`;
              }}
              className="gap-2"
            >
              <Mail className="size-4" />
              Contact Advisor
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <ShieldCheck className="size-4 text-primary" />
              Advising Scope
            </div>
            <p className="text-sm text-foreground">
              Curriculum planning, course prerequisites, and academic probation guidance.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <GraduationCap className="size-4 text-primary" />
              Requests & Approvals
            </div>
            <p className="text-sm text-foreground">
              Reviews schedule submissions, course swap petitions, and extra credit hours.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
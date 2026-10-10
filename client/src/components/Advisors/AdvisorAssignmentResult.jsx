import { CheckCircle2, GraduationCap, UserCheck, ArrowRight, Mail } from 'lucide-react';
import { Card, CardContent } from '../ui/card.jsx';
import { Badge } from '../ui/badge.jsx';

export function AdvisorAssignmentResult({ result }) {
  if (!result) {
    return null;
  }

  const studentInitials = result.student?.fullName
    ? result.student.fullName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'ST';

  const advisorInitials = result.advisor?.fullName
    ? result.advisor.fullName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'AD';

  return (
    <Card className="mt-6 border-border bg-card">
      <CardContent className="space-y-5 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>Advisor Assignment Confirmed</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
          {/* Student Panel */}
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card font-bold text-sm text-foreground shadow-xs">
              {studentInitials}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <Badge variant="outline" className="text-[10px] gap-1 px-1.5 py-0">
                <GraduationCap className="size-3 text-muted-foreground" />
                Advising Student
              </Badge>
              <p className="font-semibold text-sm text-foreground truncate">
                {result.student?.fullName}
              </p>
              <div className="flex items-center gap-1 text-xs text-muted-foreground font-mono">
                <Mail className="size-3 shrink-0" />
                <span className="truncate">{result.student?.gucEmail}</span>
              </div>
            </div>
          </div>

          <div className="hidden md:flex justify-center text-muted-foreground">
            <ArrowRight className="size-5" />
          </div>

          {/* Advisor Panel */}
          <div className="flex items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 font-bold text-sm text-primary shadow-xs">
              {advisorInitials}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <Badge variant="secondary" className="text-[10px] gap-1 px-1.5 py-0">
                <UserCheck className="size-3 text-muted-foreground" />
                Assigned Advisor
              </Badge>
              <p className="font-semibold text-sm text-foreground truncate">
                {result.advisor?.fullName}
              </p>
              <div className="flex items-center gap-1 text-xs text-muted-foreground font-mono">
                <Mail className="size-3 shrink-0" />
                <span className="truncate">{result.advisor?.gucEmail}</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

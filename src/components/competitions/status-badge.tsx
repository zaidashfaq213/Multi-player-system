import { Badge } from '@/components/ui/badge';
import { CompetitionStatus, MatchStatus } from '@/shared/enums';

export function CompetitionStatusBadge({
  status,
  entryOpen,
}: {
  status: CompetitionStatus;
  entryOpen?: boolean;
}) {
  if (status === CompetitionStatus.ACTIVE)
    return (
      <Badge tone="live">
        <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-white" /> Live
      </Badge>
    );
  if (status === CompetitionStatus.OPEN)
    return (
      <Badge tone={entryOpen ? 'accent' : 'info'}>{entryOpen ? 'Open entry' : 'Scheduled'}</Badge>
    );
  if (status === CompetitionStatus.COMPLETED) return <Badge tone="success">Completed</Badge>;
  if (status === CompetitionStatus.VOIDED) return <Badge tone="danger">Voided</Badge>;
  return <Badge tone="outline">Draft</Badge>;
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  if (status === MatchStatus.LIVE) return <Badge tone="live">Live</Badge>;
  if (status === MatchStatus.COMPLETED) return <Badge tone="neutral">Full time</Badge>;
  if (status === MatchStatus.VOIDED) return <Badge tone="danger">Voided</Badge>;
  if (status === MatchStatus.DISPUTED) return <Badge tone="danger">Disputed</Badge>;
  return <Badge tone="outline">Scheduled</Badge>;
}

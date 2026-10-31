import type { CampaignStatus } from '@postwoman/contracts';
import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

// The campaign list's status chip (D-110 (2), list.html); the campaign page has its own stamp badge.
// The word always shows (1.4.1). "Sent with problems" comes from the server (D-117 (1)); Starting shows as Sending (E9).

export const STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  sending: 'Sending',
  stopped: 'Stopped',
  halted: 'Halted',
  sent: 'Sent',
};

export function StatusBadge({ status, problems }: { status: CampaignStatus; problems: boolean | null }) {
  if (status === 'sent' && problems) {
    return (
      <Badge variant="warning">
        <TriangleAlertIcon aria-hidden="true" />
        Sent with problems
      </Badge>
    );
  }
  if (status === 'sent') {
    return (
      <Badge variant="success">
        <CircleCheckIcon aria-hidden="true" />
        Sent
      </Badge>
    );
  }
  if (status === 'sending') return <Badge variant="progress">Sending</Badge>;
  return <Badge variant={status === 'halted' ? 'danger' : 'neutral'}>{STATUS_LABEL[status]}</Badge>;
}

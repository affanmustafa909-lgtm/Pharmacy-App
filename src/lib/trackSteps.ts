import type { OrderStatusStep } from '../types';

function formatClock(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Positive assignment / confirm labels from backend OrderActivity — exclude waiting/declined. */
export function isPositiveRiderAssignmentLabel(label: string) {
  const l = label.trim().toLowerCase();
  if (!l) return false;
  if (l.includes('waiting for rider')) return false;
  if (l.includes('declined')) return false;
  return (
    l.startsWith('rider assigned') ||
    l.startsWith('rider reassigned') ||
    l === 'rider confirmed order'
  );
}

export function isRiderConfirmedLabel(label: string) {
  const l = label.trim().toLowerCase();
  return l === 'rider confirmed order' || l.includes('preparing order') || /^prepar/.test(l);
}

export function isPickupLabel(label: string) {
  const l = label.trim().toLowerCase();
  return l.includes('picked up') || l.includes('collected from pharmacy');
}

export function isOnWayLabel(label: string) {
  const l = label.trim().toLowerCase();
  return l.includes('out for delivery') || l.includes('on the way') || l.includes('en route');
}

export function isDeliveredLabel(label: string) {
  const l = label.trim().toLowerCase();
  return l.startsWith('delivered') || l.includes('delivered to customer');
}

/**
 * Map backend OrderStatus + assignment + activities to customer-facing timeline steps.
 * Trusts `assignmentStatus` from tracking API when provided.
 */
export function buildTrackingSteps(
  status: string,
  assignmentStatus: 'assigned' | 'unassigned' | undefined,
  activities: Array<{ label: string; at: string }> | undefined,
  createdAt?: string,
  deliveredAt?: string | null,
): OrderStatusStep[] {
  const positiveAssign = Boolean(activities?.some((a) => isPositiveRiderAssignmentLabel(a.label)));
  const assigned =
    assignmentStatus === 'assigned' || (assignmentStatus !== 'unassigned' && positiveAssign);

  const rank: Record<string, number> = {
    placed: 1,
    preparing: 2,
    ready_for_pickup: 3,
    collected: 4,
    out_for_delivery: 5,
    delivered: 6,
    cancelled: 0,
  };
  const statusRank = rank[status] ?? 1;
  const findActivity = (pred: (label: string) => boolean) =>
    activities?.find((a) => pred(a.label))?.at;

  if (status === 'cancelled') {
    return [
      { id: 'placed', title: 'Order placed', timeLabel: formatClock(createdAt), completed: true },
      {
        id: 'cancelled',
        title: 'Cancelled',
        timeLabel: formatClock(
          findActivity((l) => /cancel/i.test(l)) || deliveredAt,
        ),
        completed: true,
      },
    ];
  }

  const confirmed =
    statusRank >= 2 || Boolean(activities?.some((a) => isRiderConfirmedLabel(a.label)));
  const picked =
    statusRank >= 4 ||
    status === 'out_for_delivery' ||
    status === 'delivered' ||
    Boolean(activities?.some((a) => isPickupLabel(a.label)));
  const onWay = statusRank >= 5 || status === 'delivered';
  const delivered = statusRank >= 6;

  // On-the-way timestamp: prefer explicit on-way labels, else pickup time as transit start.
  const onWayAt =
    findActivity(isOnWayLabel) || (onWay ? findActivity(isPickupLabel) : undefined);

  return [
    {
      id: 'placed',
      title: 'Order placed',
      timeLabel: formatClock(createdAt),
      completed: statusRank >= 1,
    },
    {
      id: 'confirmed',
      title: 'Confirmed / preparing',
      timeLabel: formatClock(findActivity(isRiderConfirmedLabel)),
      completed: confirmed,
    },
    {
      id: 'assigned',
      title: assigned ? 'Rider assigned' : 'Waiting for rider assignment',
      timeLabel: formatClock(findActivity(isPositiveRiderAssignmentLabel)),
      completed: assigned,
    },
    {
      id: 'picked',
      title: 'Picked up from pharmacy',
      timeLabel: formatClock(findActivity(isPickupLabel)),
      completed: picked,
    },
    {
      id: 'on_way',
      title: 'On the way',
      timeLabel: formatClock(onWayAt),
      completed: onWay,
    },
    {
      id: 'delivered',
      title: 'Delivered',
      timeLabel: formatClock(deliveredAt || findActivity(isDeliveredLabel)),
      completed: delivered,
    },
  ];
}

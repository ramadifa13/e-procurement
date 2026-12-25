const dayMs = 24 * 60 * 60 * 1000;

export function deadlineBand(dueAt: Date, now: Date): '30' | '7' | '1' | 'overdue' | null {
  const days = Math.ceil((dueAt.getTime() - now.getTime()) / dayMs);
  if (days < 0) return 'overdue';
  if (days <= 1) return '1';
  if (days <= 7) return '7';
  if (days <= 30) return '30';
  return null;
}

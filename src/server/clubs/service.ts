import 'server-only';
import { prisma } from '@/server/db/prisma';
import type { ClubSummary } from '@/shared/api';

/** R03.4 (read-only in M1) — the 26 provisioned clubs, alphabetical. */
export async function listClubs(): Promise<ClubSummary[]> {
  const rows = await prisma.club.findMany({
    where: { isActive: true },
    orderBy: { letter: 'asc' },
    select: { id: true, letter: true, name: true, description: true, badgeColor: true },
  });
  return rows;
}

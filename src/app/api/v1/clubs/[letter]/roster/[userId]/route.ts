import { route } from '@/server/http/route';
import { prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { entries } from '@/server/competitions/entries';
import { captainRemoveMemberSchema } from '@/shared/validation';
import type { z } from 'zod';

/** Captain removes a player from the club roster before lock (fee refunded). */
export const DELETE = route<
  z.infer<typeof captainRemoveMemberSchema>,
  undefined,
  { letter: string; userId: string }
>(
  {
    body: captainRemoveMemberSchema,
    openapi: {
      method: 'delete',
      path: '/clubs/{letter}/roster/{userId}',
      tag: 'Clubs',
      summary: 'Captain removes a player from the roster',
    },
  },
  async (ctx) => {
    const club = await prisma.club.findUnique({
      where: { letter: ctx.params.letter.toUpperCase() },
      select: { id: true },
    });
    if (!club) throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Club not found.');
    return ctx.json(
      await entries.removeMember(
        club.id,
        ctx.body.competitionId,
        ctx.params.userId,
        ctx.user!,
        ctx.body.reason,
        ctx.client,
      ),
    );
  },
);

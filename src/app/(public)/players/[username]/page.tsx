import { notFound } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Crest } from '@/components/ui/crest';
import { Badge } from '@/components/ui/badge';
import { Stat } from '@/components/ui/stat';
import { getCurrentAuth } from '@/server/auth/current-user';
import { getProfileByUsername } from '@/server/users/profile';
import { ApiError } from '@/server/http/errors';
import { UserRole } from '@/shared/enums';

/** Public player profile (R02.7). */
export default async function PlayerPage({ params }: PageProps<'/players/[username]'>) {
  const [{ username }, auth] = await Promise.all([params, getCurrentAuth()]);
  let user;
  try {
    user = await getProfileByUsername(username, auth?.role === UserRole.PLATFORM_ADMIN);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-4">
        <Avatar name={user.displayName} src={user.avatarUrl} size="xl" />
        <div>
          <p className="label-caps">Player</p>
          <h1 className="text-h1 font-bold">{user.displayName}</h1>
          <p className="text-sm text-fg-muted">
            @{user.username}
            {user.country ? ` · ${user.country}` : ''}
          </p>
        </div>
        {user.role !== UserRole.PLAYER ? (
          <Badge tone="accent" className="ml-auto">
            {user.role.replace('_', ' ')}
          </Badge>
        ) : null}
      </div>
      {user.bio ? <p className="mt-4 text-fg-muted">{user.bio}</p> : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Matches" value={user.stats.matchesPlayed} />
        <Stat label="Wins" value={user.stats.wins} accent />
        <Stat label="Total points" value={user.stats.totalPoints} />
      </div>
      {user.currentClub ? (
        <div className="card mt-6 flex items-center gap-3 p-4">
          <Crest letter={user.currentClub.letter} size="lg" />
          <div>
            <p className="font-semibold">{user.currentClub.name}</p>
            <p className="text-[12px] text-fg-muted">{user.currentClub.competitionName}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Pure competition engine: fixture generation (R05.4) and standings / winner determination
 * with configurable tie-breaks (R05.7). No I/O — fully unit-tested in tests/unit/engine.test.ts.
 */

export interface EngineClub {
  clubId: string;
  /** Sort key for deterministic ordering (club letter). */
  letter: string;
  seed?: number;
}

export interface GeneratedFixture {
  round: number;
  sequence: number;
  homeClubId: string;
  /** null = bye (knockout only — round robin byes are simply omitted). */
  awayClubId: string | null;
}

// ---------------------------------------------------------------- Round robin

/**
 * Circle method. n clubs → n−1 rounds (n even) or n rounds (n odd, each club rests once).
 * `legs = 2` appends a second cycle with home/away swapped. `maxRounds` truncates.
 */
export function generateRoundRobin(
  clubs: EngineClub[],
  options: { legs?: 1 | 2; maxRounds?: number } = {},
): GeneratedFixture[] {
  const legs = options.legs ?? 1;
  const ordered = [...clubs].sort((a, b) => a.letter.localeCompare(b.letter));
  if (ordered.length < 2) return [];

  const slots: (EngineClub | null)[] = [...ordered];
  if (slots.length % 2 === 1) slots.push(null); // bye slot
  const n = slots.length;
  const roundsPerLeg = n - 1;
  const fixtures: GeneratedFixture[] = [];

  let rotation = [...slots];
  for (let r = 0; r < roundsPerLeg; r++) {
    const round = r + 1;
    let sequence = 1;
    for (let i = 0; i < n / 2; i++) {
      const a = rotation[i];
      const b = rotation[n - 1 - i];
      if (!a || !b) continue; // one of them rests this round
      // Alternate home advantage so the fixed club is not always at home.
      const homeFirst = (r + i) % 2 === 0;
      fixtures.push({
        round,
        sequence: sequence++,
        homeClubId: homeFirst ? a.clubId : b.clubId,
        awayClubId: homeFirst ? b.clubId : a.clubId,
      });
    }
    // Rotate all but the first slot.
    const [fixed, ...rest] = rotation;
    rest.unshift(rest.pop()!);
    rotation = [fixed!, ...rest];
  }

  if (legs === 2) {
    const secondLeg = fixtures.map((f) => ({
      ...f,
      round: f.round + roundsPerLeg,
      homeClubId: f.awayClubId!,
      awayClubId: f.homeClubId,
    }));
    fixtures.push(...secondLeg);
  }

  const maxRounds = options.maxRounds;
  return maxRounds ? fixtures.filter((f) => f.round <= maxRounds) : fixtures;
}

export function roundRobinRoundCount(clubCount: number, legs: 1 | 2 = 1): number {
  if (clubCount < 2) return 0;
  const perLeg = clubCount % 2 === 0 ? clubCount - 1 : clubCount;
  return perLeg * legs;
}

// ---------------------------------------------------------------- Knockout

export function bracketSize(clubCount: number): number {
  let size = 2;
  while (size < clubCount) size *= 2;
  return size;
}

export function knockoutRoundCount(clubCount: number): number {
  return Math.log2(bracketSize(clubCount));
}

/**
 * Seeds clubs 1..n (alphabetical or via the supplied `seed` values), pads to a power of two
 * with byes, and pairs seed i with seed (size + 1 − i). A bye is a fixture with `awayClubId`
 * null — the home club advances automatically.
 */
export function generateKnockoutFirstRound(
  clubs: EngineClub[],
  seeding: 'alphabetical' | 'random' = 'alphabetical',
  rng: () => number = Math.random,
): { fixtures: GeneratedFixture[]; seeds: Map<string, number> } {
  const list = [...clubs];
  if (seeding === 'random') {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
  } else {
    list.sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0) || a.letter.localeCompare(b.letter));
  }
  const size = bracketSize(list.length);
  const seeds = new Map<string, number>();
  list.forEach((c, i) => seeds.set(c.clubId, i + 1));

  const fixtures: GeneratedFixture[] = [];
  for (let i = 0; i < size / 2; i++) {
    const high = list[i];
    const low = list[size - 1 - i];
    if (!high) continue;
    fixtures.push({
      round: 1,
      sequence: i + 1,
      homeClubId: high.clubId,
      awayClubId: low?.clubId ?? null,
    });
  }
  return { fixtures, seeds };
}

export interface CompletedKnockoutMatch {
  round: number;
  sequence: number;
  winnerClubId: string | null;
}

/**
 * Builds round `r + 1` from the winners of round `r`. Winners of sequences (2k−1, 2k) meet at
 * sequence k. Returns [] while any match of round `r` still has no winner.
 */
export function generateNextKnockoutRound(
  previousRound: CompletedKnockoutMatch[],
  r: number,
): GeneratedFixture[] {
  const matches = previousRound
    .filter((m) => m.round === r)
    .sort((a, b) => a.sequence - b.sequence);
  if (matches.length === 0 || matches.some((m) => !m.winnerClubId)) return [];
  const next: GeneratedFixture[] = [];
  for (let i = 0; i < matches.length; i += 2) {
    const a = matches[i]!;
    const b = matches[i + 1];
    next.push({
      round: r + 1,
      sequence: i / 2 + 1,
      homeClubId: a.winnerClubId!,
      awayClubId: b?.winnerClubId ?? null,
    });
  }
  return next;
}

// ---------------------------------------------------------------- Scheduling

export function scheduleRound(startsAt: Date, round: number, roundIntervalMinutes: number): Date {
  return new Date(startsAt.getTime() + (round - 1) * roundIntervalMinutes * 60_000);
}

// ---------------------------------------------------------------- Standings

export interface CompletedMatch {
  homeClubId: string;
  awayClubId: string | null;
  homeScore: number;
  awayScore: number;
  winnerClubId: string | null;
  completedAt: Date | null;
}

export interface StandingStats {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoreFor: number;
  scoreAgainst: number;
  points: number;
  /** Last five results, oldest → newest, e.g. "WWLDW". */
  form: string;
}

export const LEAGUE_POINTS = { win: 3, draw: 1, loss: 0 } as const;

export type TieBreak = 'total_points' | 'head_to_head' | 'highest_individual' | 'alphabetical';

/** Aggregates completed, non-bye matches into per-club stats. */
export function computeStandingStats(
  clubIds: string[],
  matches: CompletedMatch[],
): Map<string, StandingStats> {
  const stats = new Map<string, StandingStats>();
  for (const id of clubIds)
    stats.set(id, {
      clubId: id,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      scoreFor: 0,
      scoreAgainst: 0,
      points: 0,
      form: '',
    });

  const ordered = [...matches]
    .filter((m) => m.awayClubId)
    .sort((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0));
  const formLog = new Map<string, string[]>();

  for (const m of ordered) {
    const home = stats.get(m.homeClubId);
    const away = stats.get(m.awayClubId!);
    if (!home || !away) continue;
    home.played++;
    away.played++;
    home.scoreFor += m.homeScore;
    home.scoreAgainst += m.awayScore;
    away.scoreFor += m.awayScore;
    away.scoreAgainst += m.homeScore;
    const draw = m.winnerClubId === null;
    const homeWon = m.winnerClubId === m.homeClubId;
    if (draw) {
      home.drawn++;
      away.drawn++;
      home.points += LEAGUE_POINTS.draw;
      away.points += LEAGUE_POINTS.draw;
    } else if (homeWon) {
      home.won++;
      away.lost++;
      home.points += LEAGUE_POINTS.win;
    } else {
      away.won++;
      home.lost++;
      away.points += LEAGUE_POINTS.win;
    }
    (formLog.get(home.clubId) ?? formLog.set(home.clubId, []).get(home.clubId)!).push(
      draw ? 'D' : homeWon ? 'W' : 'L',
    );
    (formLog.get(away.clubId) ?? formLog.set(away.clubId, []).get(away.clubId)!).push(
      draw ? 'D' : homeWon ? 'L' : 'W',
    );
  }
  for (const [id, log] of formLog) stats.get(id)!.form = log.slice(-5).join('');
  return stats;
}

export interface RankingInput {
  stats: StandingStats[];
  matches: CompletedMatch[];
  tieBreakRules: TieBreak[];
  /** clubId → letter (for the alphabetical fallback). */
  letters: Map<string, string>;
  /** clubId → highest individual player score in this competition (optional). */
  highestIndividual?: Map<string, number>;
}

/**
 * Orders clubs by league points, then applies the configured tie-breaks in order among
 * equal-point groups, then falls back to alphabetical for determinism.
 */
export function rankStandings(input: RankingInput): StandingStats[] {
  const { stats, matches, tieBreakRules, letters, highestIndividual } = input;

  const headToHeadPoints = (group: StandingStats[]): Map<string, number> => {
    const ids = new Set(group.map((g) => g.clubId));
    const pts = new Map<string, number>();
    for (const id of ids) pts.set(id, 0);
    for (const m of matches) {
      if (!m.awayClubId || !ids.has(m.homeClubId) || !ids.has(m.awayClubId)) continue;
      if (m.winnerClubId === null) {
        pts.set(m.homeClubId, pts.get(m.homeClubId)! + LEAGUE_POINTS.draw);
        pts.set(m.awayClubId, pts.get(m.awayClubId)! + LEAGUE_POINTS.draw);
      } else {
        pts.set(m.winnerClubId, pts.get(m.winnerClubId)! + LEAGUE_POINTS.win);
      }
    }
    return pts;
  };

  const compareWithin = (group: StandingStats[]) => {
    const h2h = tieBreakRules.includes('head_to_head') ? headToHeadPoints(group) : null;
    return (a: StandingStats, b: StandingStats): number => {
      for (const rule of tieBreakRules) {
        let d = 0;
        if (rule === 'total_points') d = b.scoreFor - a.scoreFor;
        else if (rule === 'head_to_head' && h2h)
          d = (h2h.get(b.clubId) ?? 0) - (h2h.get(a.clubId) ?? 0);
        else if (rule === 'highest_individual')
          d = (highestIndividual?.get(b.clubId) ?? 0) - (highestIndividual?.get(a.clubId) ?? 0);
        else if (rule === 'alphabetical')
          d = (letters.get(a.clubId) ?? '').localeCompare(letters.get(b.clubId) ?? '');
        if (d !== 0) return d;
      }
      return (letters.get(a.clubId) ?? '').localeCompare(letters.get(b.clubId) ?? '');
    };
  };

  const byPoints = [...stats].sort((a, b) => b.points - a.points);
  const result: StandingStats[] = [];
  let i = 0;
  while (i < byPoints.length) {
    let j = i;
    while (j < byPoints.length && byPoints[j]!.points === byPoints[i]!.points) j++;
    const group = byPoints.slice(i, j);
    result.push(...group.sort(compareWithin(group)));
    i = j;
  }
  return result;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

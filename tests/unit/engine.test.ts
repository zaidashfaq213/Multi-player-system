import { describe, expect, it } from 'vitest';
import {
  bracketSize,
  computeStandingStats,
  generateKnockoutFirstRound,
  generateNextKnockoutRound,
  generateRoundRobin,
  knockoutRoundCount,
  rankStandings,
  roundRobinRoundCount,
  scheduleRound,
  slugify,
} from '@/server/competitions/engine';

const clubs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ clubId: `c${i}`, letter: String.fromCharCode(65 + i) }));

describe('round robin (R05.4)', () => {
  it('26 clubs → 25 rounds × 13 matches, every pair exactly once', () => {
    const f = generateRoundRobin(clubs(26));
    expect(f).toHaveLength(325);
    expect(new Set(f.map((x) => x.round)).size).toBe(25);
    const pairs = new Set(f.map((x) => [x.homeClubId, x.awayClubId].sort().join('-')));
    expect(pairs.size).toBe(325);
    for (let r = 1; r <= 25; r++) {
      const round = f.filter((x) => x.round === r);
      expect(round).toHaveLength(13);
      const seen = new Set(round.flatMap((x) => [x.homeClubId, x.awayClubId]));
      expect(seen.size).toBe(26); // each club plays exactly once per round
    }
  });
  it('odd club count gives each club one rest round', () => {
    const f = generateRoundRobin(clubs(5));
    expect(roundRobinRoundCount(5)).toBe(5);
    expect(f).toHaveLength(10);
    expect(f.every((x) => x.awayClubId !== null)).toBe(true);
  });
  it('double round robin swaps home and away', () => {
    const f = generateRoundRobin(clubs(4), { legs: 2 });
    expect(f).toHaveLength(12);
    const first = f.find((x) => x.round === 1)!;
    const mirror = f.find(
      (x) =>
        x.round === 4 && x.homeClubId === first.awayClubId && x.awayClubId === first.homeClubId,
    );
    expect(mirror).toBeDefined();
  });
  it('maxRounds truncates', () => {
    expect(generateRoundRobin(clubs(26), { maxRounds: 3 }).every((x) => x.round <= 3)).toBe(true);
  });
});

describe('knockout (R05.1)', () => {
  it('26 clubs → 32 bracket, 5 rounds, 6 byes for the top seeds', () => {
    expect(bracketSize(26)).toBe(32);
    expect(knockoutRoundCount(26)).toBe(5);
    const { fixtures, seeds } = generateKnockoutFirstRound(clubs(26));
    expect(fixtures).toHaveLength(16);
    expect(fixtures.filter((f) => f.awayClubId === null)).toHaveLength(6);
    expect(seeds.get('c0')).toBe(1);
    expect(fixtures[0]).toMatchObject({ homeClubId: 'c0', awayClubId: null }); // seed 1 gets a bye
  });
  it('builds the next round from winners', () => {
    const prev = [
      { round: 1, sequence: 1, winnerClubId: 'c0' },
      { round: 1, sequence: 2, winnerClubId: 'c5' },
      { round: 1, sequence: 3, winnerClubId: 'c2' },
      { round: 1, sequence: 4, winnerClubId: 'c7' },
    ];
    expect(generateNextKnockoutRound(prev, 1)).toEqual([
      { round: 2, sequence: 1, homeClubId: 'c0', awayClubId: 'c5' },
      { round: 2, sequence: 2, homeClubId: 'c2', awayClubId: 'c7' },
    ]);
    expect(generateNextKnockoutRound([{ round: 1, sequence: 1, winnerClubId: null }], 1)).toEqual(
      [],
    );
  });
  it('random seeding is deterministic for a given rng', () => {
    const a = generateKnockoutFirstRound(clubs(8), 'random', () => 0.42);
    const b = generateKnockoutFirstRound(clubs(8), 'random', () => 0.42);
    expect(a.fixtures).toEqual(b.fixtures);
  });
});

describe('standings + tie-breaks (R05.7)', () => {
  const letters = new Map([
    ['a', 'A'],
    ['b', 'B'],
    ['c', 'C'],
  ]);
  const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h));
  const matches = [
    {
      homeClubId: 'a',
      awayClubId: 'b',
      homeScore: 50,
      awayScore: 40,
      winnerClubId: 'a',
      completedAt: at(1),
    },
    {
      homeClubId: 'b',
      awayClubId: 'c',
      homeScore: 30,
      awayScore: 60,
      winnerClubId: 'c',
      completedAt: at(2),
    },
    {
      homeClubId: 'c',
      awayClubId: 'a',
      homeScore: 45,
      awayScore: 45,
      winnerClubId: null,
      completedAt: at(3),
    },
  ];
  it('aggregates played/won/drawn/lost/points/form', () => {
    const s = computeStandingStats(['a', 'b', 'c'], matches);
    expect(s.get('a')).toMatchObject({
      played: 2,
      won: 1,
      drawn: 1,
      lost: 0,
      points: 4,
      scoreFor: 95,
      form: 'WD',
    });
    expect(s.get('c')).toMatchObject({ played: 2, won: 1, drawn: 1, points: 4, scoreFor: 105 });
    expect(s.get('b')).toMatchObject({ played: 2, lost: 2, points: 0 });
  });
  it('total_points then head_to_head then alphabetical', () => {
    const stats = [...computeStandingStats(['a', 'b', 'c'], matches).values()];
    const ranked = rankStandings({ stats, matches, tieBreakRules: ['total_points'], letters });
    expect(ranked.map((r) => r.clubId)).toEqual(['c', 'a', 'b']); // c 105 > a 95 on total points
    const h2h = rankStandings({
      stats,
      matches,
      tieBreakRules: ['head_to_head', 'alphabetical'],
      letters,
    });
    expect(h2h.map((r) => r.clubId)).toEqual(['a', 'c', 'b']); // a–c drew → alphabetical
  });
  it('highest_individual uses the supplied map', () => {
    const stats = [...computeStandingStats(['a', 'b', 'c'], matches).values()];
    const ranked = rankStandings({
      stats,
      matches,
      tieBreakRules: ['highest_individual'],
      letters,
      highestIndividual: new Map([
        ['a', 99],
        ['c', 10],
      ]),
    });
    expect(ranked[0]!.clubId).toBe('a');
  });
});

describe('helpers', () => {
  it('schedules rounds at the configured interval', () => {
    const start = new Date('2026-10-01T18:00:00Z');
    expect(scheduleRound(start, 3, 1440).toISOString()).toBe('2026-10-03T18:00:00.000Z');
  });
  it('slugifies', () => {
    expect(slugify('Season 04 — Main!')).toBe('season-04-main');
  });
});

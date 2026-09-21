import Link from 'next/link';
import {
  ArrowRight,
  Brain,
  CalendarDays,
  Coins,
  Crown,
  Eye,
  Lock,
  ShieldCheck,
  Sparkles,
  Timer,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Crest } from '@/components/ui/crest';
import { CompetitionCard } from '@/components/competitions/competition-card';
import { clubs as clubService } from '@/server/clubs/service';
import { competitions } from '@/server/competitions/service';
import { getCurrentUser } from '@/server/auth/current-user';
import { DEFAULT_ROSTER_CAPACITY, INITIAL_CLUB_COUNT } from '@/shared/constants';
import { formatMoney } from '@/lib/money';

const steps = [
  { n: '01', Icon: Users, title: 'Join a club', body: 'Choose A to Z. Ten seats per club, first come first served. Your captain builds the squad.' },
  { n: '02', Icon: Sparkles, title: 'Practice for free', body: 'Learn the Knowledge Battle before any competition asks for an entry fee.' },
  { n: '03', Icon: Zap, title: 'Play the rounds', body: 'Both clubs get the same timed questions. Every player’s score feeds the club total, live.' },
  { n: '04', Icon: Trophy, title: 'Win the pool', body: 'One table decides the season. The top club’s ten players split the prize.' },
];

const types = [
  { Icon: Crown, title: 'Main Championship', body: 'The season. Round robin across all 26 clubs — every club plays every club.', tag: 'Season' },
  { Icon: CalendarDays, title: 'Weekend Competition', body: 'Short, regular knockouts. Two evenings, one bracket, one winner.', tag: 'Regular' },
  { Icon: Sparkles, title: 'Special Events', body: 'Themed formats, sponsor cups and one-off challenges.', tag: 'Events' },
  { Icon: Brain, title: 'Free Practice', body: 'Unranked, always free. Understand the game before you pay anything.', tag: 'Free' },
];

const fairness = [
  { Icon: ShieldCheck, title: 'Server-decided scores', body: 'Your device sends answers, never scores. The server calculates every point.' },
  { Icon: Eye, title: 'Every cent traceable', body: 'A double-entry ledger records each fee, refund and prize with a TXN reference you can see.' },
  { Icon: Lock, title: 'Locked rosters', body: 'Once a season starts, no transfers and no late entries. What you see on the table is what plays.' },
  { Icon: Timer, title: 'Same questions, same clock', body: 'Both clubs receive identical timed questions. Accuracy first, speed second.' },
];

const faqs = [
  { q: 'Do I have to pay to play?', a: 'No. Free practice is always open. Paid competitions show the entry fee, prize pool and platform fee before you enter, and you can leave for a full refund until the roster locks.' },
  { q: 'How many players are in a club?', a: `Ten. Every club has a captain who recruits nine more. ${INITIAL_CLUB_COUNT} clubs × ${DEFAULT_ROSTER_CAPACITY} players form the founding season.` },
  { q: 'What is the game?', a: 'A head-to-head Knowledge Battle. Two clubs answer the same timed questions in rounds; each player’s score adds to the club total. The club with the higher total wins the match.' },
  { q: 'Can I be in more than one club?', a: 'One club per competition. You can enter several competitions, and represent different clubs in each.' },
  { q: 'How are prizes paid?', a: 'Prize credits go to the winning club’s players’ wallets after the admin publishes the result. Distribution rules are shown before the final round.' },
];

export default async function LandingPage() {
  const [clubList, lobby, user] = await Promise.all([
    clubService.list({}),
    competitions.list({ page: 1, limit: 6 }),
    getCurrentUser(),
  ]);
  const context = clubList[0]?.contextCompetition ?? null;
  const contextDetail = context ? await competitions.detail(await competitions.getRowById(context.id), null) : null;
  const table = contextDetail
    ? [...contextDetail.standings].filter((s) => s.isParticipating).sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || b.points - a.points).slice(0, 8)
    : [];
  const openNow = lobby.items.filter((c) => c.status === 'open' || c.status === 'active').slice(0, 2);
  const seatsFilled = clubList.reduce((s, c) => s + c.seatsFilled, 0);
  const seatsTotal = clubList.reduce((s, c) => s + c.seatCapacity, 0);
  const ctaHref = user ? '/dashboard' : '/register';
  const prize = openNow[0]?.prizePool;

  return (
    <div>
      {/* ───────────────────────────────── Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 lg:pt-16">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <Badge tone="live" className="mb-5">
              <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-white" />
              {context ? `${context.name} · ${context.status === 'active' ? 'live now' : 'entries open'}` : 'Season 01 · founding clubs forming'}
            </Badge>
            <h1 className="text-display font-bold uppercase text-fg">
              Pick a club.
              <br />
              Play for it.
            </h1>
            <p className="mt-5 max-w-md text-base text-fg-muted">
              Twenty-six clubs. Ten players each. Every round your score feeds your club&apos;s total. One table decides the season.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={openNow[0] ? `/competitions/${openNow[0].slug}` : ctaHref}>
                <Button size="lg">
                  {openNow[0] ? 'Enter competition' : 'Join the league'} <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="#how-it-works">
                <Button size="lg" variant="secondary">
                  How it works
                </Button>
              </Link>
            </div>

            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-border pt-6">
              <div>
                <dt className="label-caps">Seats filled</dt>
                <dd className="mt-1 mono-num text-3xl font-semibold">{seatsFilled}</dd>
              </div>
              <div>
                <dt className="label-caps">Remaining</dt>
                <dd className="mt-1 mono-num text-3xl font-semibold">{seatsTotal - seatsFilled}</dd>
              </div>
              <div>
                <dt className="label-caps">{prize ? 'Prize pool' : 'Entry'}</dt>
                <dd className="mt-1 mono-num text-3xl font-semibold text-accent">{prize ? formatMoney(prize.minor, prize.currency, { compact: true }) : 'Free'}</dd>
              </div>
            </dl>
          </div>

          {/* Live table + open now — mirrors the approved landing mockup */}
          <div className="space-y-4">
            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="label-caps">Live table · top 8</p>
                {context ? <Badge tone={context.status === 'active' ? 'live' : 'accent'}>{context.status === 'active' ? 'Updating live' : 'Seats filling'}</Badge> : <Badge tone="outline">Season not started</Badge>}
              </div>
              {table.length ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="label-caps w-8 pb-2 font-normal">Pos</th>
                      <th className="label-caps pb-2 font-normal">Club</th>
                      <th className="label-caps pb-2 text-right font-normal">{context?.status === 'active' ? 'Played' : 'Seats'}</th>
                      <th className="label-caps pb-2 text-right font-normal">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {table.map((row, i) => (
                      <tr key={row.club.id}>
                        <td className="mono-num py-2 text-fg-muted">{row.position ?? i + 1}</td>
                        <td className="py-2">
                          <Link href={`/clubs/${row.club.letter.toLowerCase()}`} className="flex items-center gap-2 hover:underline">
                            <Crest letter={row.club.letter} color={row.club.badgeColor} size="sm" />
                            <span className="font-medium">{row.club.name}</span>
                            {row.isChampion ? <Badge tone="accent">Champion</Badge> : null}
                          </Link>
                        </td>
                        <td className="mono-num py-2 text-right text-fg-muted">{context?.status === 'active' ? row.played : `${row.seatsFilled}/${contextDetail?.rosterCapacity}`}</td>
                        <td className="mono-num py-2 text-right font-semibold text-accent">{row.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <ul className="grid grid-cols-6 gap-2 sm:grid-cols-9">
                  {clubList.slice(0, 18).map((c) => (
                    <li key={c.id} className="flex justify-center">
                      <Crest letter={c.letter} color={c.badgeColor} size="md" />
                    </li>
                  ))}
                </ul>
              )}
              <Link href={context ? `/competitions/${context.slug}` : '/clubs'} className="label-caps mt-4 block text-center hover:text-fg">
                {context ? `+ ${Math.max(0, (contextDetail?.standings.length ?? 26) - table.length)} more clubs · view full table` : 'view all 26 clubs'}
              </Link>
            </div>

            {openNow.length ? (
              <div>
                <p className="label-caps mb-2">Open now</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {openNow.map((c, i) => (
                    <CompetitionCard key={c.id} c={c} highlight={i === 0} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* ───────────────────────────────── How it works */}
      <section id="how-it-works" className="border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <p className="label-caps">How a season runs</p>
          <h2 className="mt-2 text-h1 font-bold">Four steps from sign-up to the prize</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <li key={s.n} className="card relative p-5">
                <span className="font-mono text-[11px] text-accent">{s.n}</span>
                <s.Icon className="mt-3 h-6 w-6 text-accent" aria-hidden />
                <p className="mt-3 text-h3 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-fg-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ───────────────────────────────── The game */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="label-caps">Game mode 01</p>
            <h2 className="mt-2 text-h1 font-bold">Head-to-Head Knowledge Battle</h2>
            <p className="mt-4 text-fg-muted">
              Club A vs Club B. Both squads receive the same questions on the same clock. Answer fast, answer right: points for accuracy, a bonus for speed. Ten individual scores add up to one club score — and the club with the higher total takes the match.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {[
                'Five timed questions per round, 15 seconds each',
                'Points for accuracy, bonus for speed',
                'Your teammates’ scores stream in live beside yours',
                'Built so new game modes can be added later without a rebuild',
              ].map((t) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="text-fg-muted">{t}</span>
                </li>
              ))}
            </ul>
          </div>
          {/* Match mock — from the mobile mockup */}
          <div className="card mx-auto w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between bg-danger px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
              <span>Live</span>
              <span>Connected ●</span>
            </div>
            <div className="grid grid-cols-3 items-center px-5 py-5 text-center">
              <div>
                <Crest letter="A" color="#E5484D" size="lg" className="mx-auto" />
                <p className="mono-num mt-2 text-3xl font-semibold">14</p>
                <p className="label-caps">Club A</p>
              </div>
              <div>
                <p className="mono-num text-xl text-accent">00:18</p>
                <p className="label-caps">Rd 3 / 5</p>
              </div>
              <div>
                <Crest letter="K" color="#4F8EF7" size="lg" className="mx-auto" />
                <p className="mono-num mt-2 text-3xl font-semibold">11</p>
                <p className="label-caps">Club K</p>
              </div>
            </div>
            <div className="mx-5 h-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full w-[56%] bg-accent" />
            </div>
            <div className="m-5 rounded-md border border-border bg-surface-2 p-4">
              <p className="label-caps">Question 3 of 5</p>
              <p className="mt-2 text-sm font-medium">Which club sits top of the table after round six?</p>
              <div className="mt-3 space-y-2">
                {['Club T', 'Club M', 'Club A', 'Club K'].map((o, i) => (
                  <div key={o} className={`rounded-md border px-3 py-2 text-sm ${i === 1 ? 'border-accent bg-accent-soft font-semibold' : 'border-border text-fg-muted'}`}>
                    {o}
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-md bg-accent py-2 text-center text-sm font-semibold text-accent-fg">Lock in answer</div>
            </div>
            <div className="border-t border-border px-5 py-3 text-sm">
              <p className="label-caps mb-2">Club A — this round</p>
              {[
                ['You', 'answering…', true],
                ['R. Adeyemi', '+2', false],
                ['L. Novak', '+1', false],
              ].map(([n, v, me]) => (
                <div key={n as string} className="flex justify-between py-1">
                  <span className={me ? 'font-semibold' : 'text-fg-muted'}>{n}</span>
                  <span className={`mono-num ${me ? 'text-danger' : ''}`}>{v}</span>
                </div>
              ))}
              <p className="label-caps mt-2">6 teammates still playing</p>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────────────────────────── The 26 clubs */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="label-caps">The founding structure</p>
              <h2 className="mt-2 text-h1 font-bold">26 clubs · 260 seats · one table</h2>
              <p className="mt-2 max-w-xl text-fg-muted">Each club is led by a captain who recruits nine players. Represent your letter, not just yourself.</p>
            </div>
            <Link href="/clubs">
              <Button variant="secondary">
                Browse clubs <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
          <ul className="mt-8 grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-13">
            {clubList.map((c) => {
              const full = c.seatsFilled >= c.seatCapacity;
              return (
                <li key={c.id}>
                  <Link href={`/clubs/${c.letter.toLowerCase()}`} className={`flex flex-col items-center gap-1.5 rounded-md border p-2 transition-colors hover:border-accent ${full ? 'border-danger/40' : 'border-border'}`}>
                    <Crest letter={c.letter} color={c.badgeColor} size="lg" />
                    <span className={`mono-num text-[10px] ${full ? 'text-danger' : 'text-fg-muted'}`}>
                      {full ? 'Full' : `${c.seatsFilled}/${c.seatCapacity}`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ───────────────────────────────── Competition types */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="label-caps">Competition types</p>
        <h2 className="mt-2 text-h1 font-bold">Something to play every week</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {types.map((t) => (
            <div key={t.title} className="card p-5">
              <div className="flex items-center justify-between">
                <t.Icon className="h-6 w-6 text-accent" aria-hidden />
                <Badge tone={t.tag === 'Free' ? 'success' : 'outline'}>{t.tag}</Badge>
              </div>
              <p className="mt-4 text-h3 font-semibold">{t.title}</p>
              <p className="mt-1 text-sm text-fg-muted">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ───────────────────────────────── Transparency */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="label-caps">Money, in the open</p>
            <h2 className="mt-2 text-h1 font-bold">You see where every entry fee goes before you pay</h2>
            <p className="mt-4 text-fg-muted">
              Every competition publishes its entry fee, the platform fee, the prize pool and how winners are paid — on the page, before entry. Your wallet keeps a full ledger with a reference for every movement.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/competitions">
                <Button>See competitions</Button>
              </Link>
              <Link href="/rules">
                <Button variant="secondary">Read the rules</Button>
              </Link>
            </div>
          </div>
          <div className="card p-5">
            <p className="label-caps">Example · $10 entry</p>
            <dl className="mt-3 space-y-2 text-sm">
              {[
                ['Entry fee per player', '$10.00', ''],
                ['Platform fee (10%)', '$1.00', 'text-fg-subtle'],
                ['To the prize pool per entry', '$9.00', ''],
                ['Guaranteed base pool', '$2,000.00', ''],
              ].map(([k, v, cls]) => (
                <div key={k} className="flex justify-between">
                  <dt className={cls || 'text-fg-muted'}>{k}</dt>
                  <dd className="mono-num font-semibold">{v}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-2">
                <dt className="text-fg-muted">If all 260 seats fill</dt>
                <dd className="mono-num text-lg font-semibold text-accent">$4,340.00</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-center gap-2 text-[12px] text-fg-muted">
              <Coins className="h-4 w-4 text-accent" aria-hidden /> Leave before roster lock and the fee returns to your wallet in full.
            </div>
          </div>
        </div>
      </section>

      {/* ───────────────────────────────── Fairness */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="label-caps">Fair by design</p>
        <h2 className="mt-2 text-h1 font-bold">Trust the table</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {fairness.map((f) => (
            <div key={f.title} className="border-l-2 border-accent pl-4">
              <f.Icon className="h-5 w-5 text-accent" aria-hidden />
              <p className="mt-3 font-semibold">{f.title}</p>
              <p className="mt-1 text-sm text-fg-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ───────────────────────────────── Captains */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              <p className="label-caps">For captains</p>
              <h2 className="mt-2 text-h1 font-bold">Build your club. Lead your letter.</h2>
              <p className="mt-4 text-fg-muted">Twenty-five founding captains represent Clubs B to Z. A captain recruits the squad, keeps it active and represents the club in every competition.</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {[
                'Manage and organise your club',
                'Invite and recruit nine players',
                'View your roster and each player’s stats',
                'Remove inactive players before roster lock',
                'Track club performance across seasons',
                'Represent the club on the live table',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2 rounded-md border border-border bg-bg px-3 py-2 text-sm">
                  <Crown className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                  <span className="text-fg-muted">{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ───────────────────────────────── FAQ */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <p className="label-caps">Questions</p>
        <h2 className="mt-2 text-h1 font-bold">Before you join</h2>
        <div className="mt-6 divide-y divide-border">
          {faqs.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
                {f.q}
                <span className="ml-4 text-fg-muted transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm text-fg-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ───────────────────────────────── Final CTA */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6">
          <h2 className="text-display font-bold uppercase">Your letter is waiting.</h2>
          <p className="mx-auto mt-4 max-w-md text-fg-muted">Create your account, practice for free, then claim a seat before the rosters lock.</p>
          <div className="mt-7 flex justify-center gap-3">
            <Link href={ctaHref}>
              <Button size="lg">
                {user ? 'Go to your dashboard' : 'Create account'} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/clubs">
              <Button size="lg" variant="secondary">
                Pick a club
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

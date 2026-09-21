import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, Coins, Gavel, ListOrdered, ShieldCheck, Swords, Users, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { prisma } from '@/server/db/prisma';
import { getPlatformSettings } from '@/server/settings/settings';
import { INITIAL_CLUB_COUNT } from '@/shared/constants';

export const metadata: Metadata = { title: 'Rules' };

/**
 * Platform rules as enforced by the engine. The numbers come from live settings so the page
 * never contradicts the code. The client's own wording (seeded content pages) renders at the
 * bottom and becomes fully editable from the admin panel in Milestone 5 (R12.5).
 */
export default async function RulesPage() {
  const [settings, pages] = await Promise.all([
    getPlatformSettings(),
    prisma.contentPage.findMany({ where: { publishedAt: { not: null } }, orderBy: { createdAt: 'asc' } }),
  ]);
  const cap = settings.rosterCapacity;
  const seats = INITIAL_CLUB_COUNT * cap;

  const sections: { id: string; Icon: typeof Users; title: string; intro: string; rules: string[] }[] = [
    {
      id: 'clubs',
      Icon: Users,
      title: '1. Clubs and rosters',
      intro: `${INITIAL_CLUB_COUNT} clubs, lettered A to Z. Each club has up to ${cap} players per competition — ${seats} seats in a full season.`,
      rules: [
        `Each club has one captain. The captain recruits the squad, can remove a player before roster lock, and represents the club in the competition.`,
        `A player holds one seat per competition. You may enter several competitions and represent a different club in each.`,
        `Seats are first come, first served. When a club reaches ${cap}/${cap} it is full for that competition.`,
        `Rosters lock at the published roster-lock time, or when the competition starts — whichever comes first. After lock there are no joins, leaves, transfers or refunds.`,
        `A club needs at least ${settings.minRosterToStart} players to start unless the organiser explicitly permits partial rosters. Clubs with no players are excluded from the fixtures.`,
        `The organiser may transfer a player between clubs before roster lock. Transfers are logged with a reason and never touch the player's wallet.`,
      ],
    },
    {
      id: 'entry',
      Icon: Wallet,
      title: '2. Entry fees, refunds and the prize pool',
      intro: 'Every competition shows its entry fee, platform fee and prize pool before you enter. Nothing is charged that was not displayed.',
      rules: [
        'Free practice competitions never charge a fee.',
        'The entry fee is debited from your wallet the moment you take a seat. If your balance is short, the entry does not happen — there are no partial entries.',
        `From each paid entry the platform retains the disclosed platform fee (default ${settings.platformFeePercent}%); the remainder goes to the prize pool. Any guaranteed base pool is added on top.`,
        'Leave before roster lock and your entry fee is returned to your wallet in full, as a refund transaction linked to the original entry.',
        'If the organiser voids a competition, every entry fee is reversed to every player automatically.',
        'Every wallet movement has a transaction reference (TXN·00000) visible in your wallet history.',
      ],
    },
    {
      id: 'gameplay',
      Icon: Swords,
      title: '3. Gameplay — the Knowledge Battle',
      intro: 'A match is Club vs Club. Both squads receive the same questions on the same clock.',
      rules: [
        'A match is played in rounds. In each round every player answers the same timed questions.',
        'Points are awarded for correct answers, with a bonus for speed. A wrong or missed answer scores zero for that question.',
        'Each player’s round score is added to their club’s total. The club with the higher total at full time wins the match.',
        'All scoring is calculated by the server. Devices submit answers, never scores. Each answer is accepted once and only within the question’s time window.',
        'A player who disconnects has a grace period to reconnect and resume. After it expires the remaining questions of that round score zero for that player.',
        'Players who do not join a match by the readiness timeout are counted as zero for that round; the match still starts for everyone else.',
      ],
    },
    {
      id: 'standings',
      Icon: ListOrdered,
      title: '4. Standings, winners and tie-breaks',
      intro: 'Round robin competitions are decided on the table; knockouts are decided by the bracket.',
      rules: [
        'Round robin: a win is worth 3 league points, a draw 1, a loss 0. Every club plays every other club (once per leg).',
        'Ties on league points are broken in the order published for that competition — by default: total club score, then head-to-head result, then highest individual player score, then alphabetical order of the club letter.',
        'Knockout: the winner of each match advances. Where the bracket is uneven, the higher seed receives a bye.',
        'The organiser reviews the final standings before publishing the result. Once published, the winning club is recorded as champion for that season.',
        'Prize credits are distributed to the winning club’s players according to the distribution rule shown on the competition page before the final round.',
      ],
    },
    {
      id: 'fair-play',
      Icon: ShieldCheck,
      title: '5. Fair play',
      intro: 'Players must be able to trust the table. These rules protect it.',
      rules: [
        'One account per person. Duplicate accounts, shared accounts or accounts operated by another person are not permitted.',
        'Using automated tools, scripts, or a second device to answer on your behalf is cheating.',
        'Collusion between clubs to fix a result is cheating.',
        'Suspicious activity is reviewed by the platform administrator. Confirmed cheating results in the affected scores being voided and the account being suspended or banned.',
        'Every administrative action — score correction, suspension, transfer, void — is written to an immutable audit log with the reason.',
      ],
    },
    {
      id: 'disputes',
      Icon: Gavel,
      title: '6. Disputes and organiser decisions',
      intro: 'If something looks wrong, raise it before the result is published.',
      rules: [
        'A club captain may dispute a match result within the window shown on the competition page.',
        'The administrator reviews the match record (every submitted answer is stored) and either confirms the result or issues a correction. Corrections never edit the original score — a new record supersedes it, and both are kept.',
        'The organiser may void a round or a competition where fairness cannot be guaranteed. Voided rounds score zero for everyone and entry fees for that round are reversed.',
        'Published results are final.',
      ],
    },
    {
      id: 'accounts',
      Icon: AlertTriangle,
      title: '7. Accounts and eligibility',
      intro: 'Keep your account yours.',
      rules: [
        'You must be 18 or older to enter a paid competition.',
        'Your email must be verified before you can join a club.',
        'Keep your password private. You can see and sign out every device from Settings → Security.',
        'The platform may suspend or ban accounts that break these rules. Suspended accounts keep their wallet balance.',
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
        {/* Sticky contents */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <p className="label-caps">Contents</p>
          <nav className="mt-3 space-y-1 text-sm" aria-label="Rules sections">
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="block rounded-md px-2 py-1 text-fg-muted hover:bg-surface-2 hover:text-fg">
                {s.title}
              </a>
            ))}
            {pages.map((p) => (
              <a key={p.id} href={`#${p.slug}`} className="block rounded-md px-2 py-1 text-fg-muted hover:bg-surface-2 hover:text-fg">
                {p.title}
              </a>
            ))}
          </nav>
          <div className="mt-6 rounded-md border border-border bg-surface p-3 text-[12px] text-fg-muted">
            <p className="flex items-center gap-2 font-semibold text-fg">
              <Coins className="h-4 w-4 text-accent" /> Current defaults
            </p>
            <dl className="mt-2 space-y-1">
              <div className="flex justify-between"><dt>Seats per club</dt><dd className="mono-num">{cap}</dd></div>
              <div className="flex justify-between"><dt>Minimum to start</dt><dd className="mono-num">{settings.minRosterToStart}</dd></div>
              <div className="flex justify-between"><dt>Platform fee</dt><dd className="mono-num">{settings.platformFeePercent}%</dd></div>
              <div className="flex justify-between"><dt>Readiness timeout</dt><dd className="mono-num">{settings.readinessTimeoutSeconds}s</dd></div>
              <div className="flex justify-between"><dt>Reconnect grace</dt><dd className="mono-num">{settings.reconnectGraceSeconds}s</dd></div>
            </dl>
          </div>
        </aside>

        <div>
          <p className="label-caps">Competition rules</p>
          <h1 className="mt-2 text-h1 font-bold">How A — Z Club League is played</h1>
          <p className="mt-3 max-w-2xl text-fg-muted">
            These rules apply to every competition on the platform. Each competition page may add its own format, schedule and prize-distribution details — those are shown before you enter and take precedence where they differ.
          </p>

          <div className="mt-10 space-y-12">
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24">
                <div className="flex items-center gap-3">
                  <s.Icon className="h-5 w-5 text-accent" aria-hidden />
                  <h2 className="text-h2 font-bold">{s.title}</h2>
                </div>
                <p className="mt-2 text-fg-muted">{s.intro}</p>
                <ol className="mt-4 space-y-3">
                  {s.rules.map((r, i) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <span className="mono-num mt-0.5 w-8 shrink-0 text-fg-subtle">
                        {s.title.split('.')[0]}.{i + 1}
                      </span>
                      <span className="text-fg">{r}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}

            {pages.map((p) => (
              <section key={p.id} id={p.slug} className="scroll-mt-24 border-t border-border pt-10">
                <div className="flex items-center gap-3">
                  <h2 className="text-h2 font-bold">{p.title}</h2>
                  <Badge tone="outline">Organiser notice</Badge>
                </div>
                <div className="mt-3 space-y-3 text-fg-muted">
                  {p.body
                    .replace(/^#+\s.*\n?/gm, '')
                    .split(/\n{1,}/)
                    .filter(Boolean)
                    .map((line, i) => (
                      <p key={i} dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.+?)\*\*/g, '<strong class="text-fg">$1</strong>').replace(/_(.+?)_/g, '<em>$1</em>') }} />
                    ))}
                </div>
              </section>
            ))}
          </div>

          <div className="card mt-12 flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="font-semibold">Ready to play by them?</p>
              <p className="text-sm text-fg-muted">Practice is free. Seats are ten per club.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/competitions" className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-strong">See competitions</Link>
              <Link href="/clubs" className="rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-2">Pick a club</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

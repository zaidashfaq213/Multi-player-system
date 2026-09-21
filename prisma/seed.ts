import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

/**
 * Idempotent seed — safe to run repeatedly:
 *  • 26 clubs A–Z (R03.1)
 *  • platform settings (roster capacity, fee %, …) (R03.3 / R04.1)
 *  • platform revenue ledger account (R09.1)
 *  • rules / how-it-works content pages (R12.5)
 *  • the first Platform Admin from SEED_ADMIN_* (R13.4: platform_admin is never assignable via API)
 */
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
// Distinct crest colours; admin-configurable afterwards.
const PALETTE = [
  '#E8A33C',
  '#4F8EF7',
  '#E5484D',
  '#30A46C',
  '#8E4EC6',
  '#F76B15',
  '#12A594',
  '#D6409F',
  '#F5D90A',
  '#3E63DD',
  '#E54D2E',
  '#46A758',
  '#6E56CF',
];

async function main() {
  // Clubs
  for (const [i, letter] of LETTERS.entries()) {
    await prisma.club.upsert({
      where: { letter },
      update: {},
      create: {
        letter,
        name: `Club ${letter}`,
        slug: `club-${letter.toLowerCase()}`,
        badgeColor: PALETTE[i % PALETTE.length]!,
      },
    });
  }

  // Platform settings
  const settings: Array<[string, unknown, string]> = [
    ['roster.capacity', 10, 'Maximum players per club per competition (R03.3)'],
    ['roster.min_to_start', 10, 'Minimum filled seats for a club to start a competition (R04.1)'],
    [
      'finance.platform_fee_percent',
      10,
      'Default platform fee % deducted from collected entry fees (R05.3)',
    ],
    ['finance.default_currency', 'USD', 'ISO-4217 currency for new wallets'],
    ['room.readiness_timeout_seconds', 60, 'Wait for readiness before a match auto-starts (R06.4)'],
    ['room.reconnect_grace_seconds', 90, 'Grace period for a disconnected player (R06.5)'],
  ];
  for (const [key, value, description] of settings) {
    await prisma.platformSetting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as never, description },
    });
  }

  // Platform revenue ledger account
  await prisma.ledgerAccount.upsert({
    where: { code: 'platform:revenue:USD' },
    update: {},
    create: { code: 'platform:revenue:USD', type: 'platform_revenue', currency: 'USD' },
  });

  // Content pages
  const pages = [
    {
      slug: 'rules',
      title: 'Competition rules',
      body: '# Competition rules\n\nTwenty-six clubs, ten players each. Every round your score feeds your club total. The club with the most points at the end of the season wins the pool.\n\n_Final wording to be supplied by the platform owner._',
    },
    {
      slug: 'how-it-works',
      title: 'How a season runs',
      body: "1. **Join a club** — choose A to Z. Ten seats, first come.\n2. **Pay the entry** — one fee per competition from your wallet.\n3. **Play rounds** — your score feeds the club total live.\n4. **Win the pool** — the top club's ten players split the prize.",
    },
  ];
  for (const page of pages) {
    await prisma.contentPage.upsert({
      where: { slug: page.slug },
      update: {},
      create: { ...page, publishedAt: new Date() },
    });
  }

  // First Platform Admin
  const email = process.env.SEED_ADMIN_EMAIL;
  const username = process.env.SEED_ADMIN_USERNAME;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (email && username && password) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      const admin = await prisma.user.create({
        data: {
          email,
          username,
          displayName: 'Platform Admin',
          passwordHash: await bcrypt.hash(password, 12),
          dateOfBirth: new Date('1990-01-01T00:00:00Z'),
          role: 'platform_admin',
          emailVerifiedAt: new Date(),
          wallet: { create: { currency: 'USD' } },
        },
      });
      await prisma.ledgerAccount.create({
        data: {
          code: `user:${admin.id}:USD`,
          type: 'user_wallet',
          currency: 'USD',
          userId: admin.id,
        },
      });
      await prisma.auditLog.create({
        data: {
          actorType: 'system',
          action: 'seed.admin.created',
          targetType: 'user',
          targetId: admin.id,
        },
      });
      console.log(`Created platform admin ${email}`);
    }
  } else {
    console.log('SEED_ADMIN_* not set — skipping admin user.');
  }

  // A ready-to-open draft so a fresh install can exercise the entry flow immediately (R05.2).
  if (!(await prisma.competition.findUnique({ where: { slug: 'season-01-main' } }))) {
    const admin = email ? await prisma.user.findUnique({ where: { email }, select: { id: true } }) : null;
    const created = await prisma.competition.create({
      data: {
        name: 'Season 01 Main',
        slug: 'season-01-main',
        description: 'The founding season. Twenty-six clubs, ten players each, every round counts.',
        rules:
          "Head-to-head Knowledge Battle. Each round both clubs answer the same timed questions; every player's score adds to the club total. Most league points after all rounds wins the pool.",
        type: 'main_championship',
        format: 'round_robin',
        entryFeeMinor: 1000n,
        platformFeeBps: 1000,
        prizePoolMinor: 0n,
        rosterCapacity: 10,
        minRosterToStart: 10,
        roundIntervalMinutes: 60 * 24 * 7,
        createdById: admin?.id ?? null,
      },
    });
    await prisma.competitionStatusEvent.create({
      data: { competitionId: created.id, toStatus: 'draft', actorType: 'system', reason: 'seed' },
    });
    console.log('Created draft competition season-01-main (open it from /admin/competitions).');
  }

  // Demo players (SEED_DEMO_PLAYERS=true, never in production): verified, funded, two are captains.
  if (process.env.SEED_DEMO_PLAYERS === 'true' && process.env.APP_ENV !== 'production') {
    const demoPassword = process.env.SEED_DEMO_PASSWORD ?? 'Demo1234pass';
    const hash = await bcrypt.hash(demoPassword, 12);
    const demo: { username: string; displayName: string; country: string; captainOf?: string }[] = [
      { username: 'amara', displayName: 'Amara Okafor', country: 'NG', captainOf: 'A' },
      { username: 'tunde', displayName: 'Tunde Bello', country: 'NG', captainOf: 'B' },
      { username: 'chidi', displayName: 'Chidi Eze', country: 'NG' },
      { username: 'zainab', displayName: 'Zainab Musa', country: 'NG' },
      { username: 'emeka', displayName: 'Emeka Obi', country: 'NG' },
    ];
    const external = await prisma.ledgerAccount.upsert({
      where: { code: 'external:USD' },
      update: {},
      create: { code: 'external:USD', type: 'external', currency: 'USD' },
    });
    for (const d of demo) {
      const demoEmail = `${d.username}@demo.local`;
      let user = await prisma.user.findUnique({ where: { email: demoEmail } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            email: demoEmail,
            username: d.username,
            displayName: d.displayName,
            country: d.country,
            passwordHash: hash,
            dateOfBirth: new Date('1996-05-10T00:00:00Z'),
            emailVerifiedAt: new Date(),
            wallet: { create: { currency: 'USD' } },
          },
        });
        const account = await prisma.ledgerAccount.create({
          data: { code: `user:${user.id}:USD`, type: 'user_wallet', currency: 'USD', userId: user.id },
        });
        // $50 demo balance as an audited adjustment (double-entry: external → wallet).
        await prisma.ledgerTransaction.create({
          data: {
            type: 'adjustment',
            status: 'completed',
            amountMinor: 5000n,
            currency: 'USD',
            description: 'Demo balance',
            referenceType: 'seed',
            completedAt: new Date(),
            entries: {
              create: [
                { accountId: external.id, direction: 'debit', amountMinor: 5000n },
                { accountId: account.id, direction: 'credit', amountMinor: 5000n },
              ],
            },
          },
        });
      }
      if (d.captainOf) {
        await prisma.club.update({ where: { letter: d.captainOf }, data: { captainId: user.id } });
        await prisma.user.update({ where: { id: user.id }, data: { role: 'club_admin' } });
      }
    }
    console.log(`Demo players: ${demo.map((d) => `${d.username}@demo.local`).join(', ')} / ${demoPassword} ($50 each)`);
  }

  console.log(
    `Seeded ${LETTERS.length} clubs, ${settings.length} settings, ${pages.length} pages.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

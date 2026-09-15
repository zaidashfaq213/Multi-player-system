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

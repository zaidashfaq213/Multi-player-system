import type { Metadata } from 'next';
import { prisma } from '@/server/db/prisma';

export const metadata: Metadata = { title: 'Rules' };

/** Content is admin-editable from M5 (R12.5); until then the seeded page is shown. */
export default async function RulesPage() {
  const pages = await prisma.contentPage.findMany({
    where: { publishedAt: { not: null } },
    orderBy: { createdAt: 'asc' },
  });
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      {pages.map((p) => (
        <article key={p.id} className="mb-10">
          <h1 className="text-h1 font-bold">{p.title}</h1>
          <div className="prose-club mt-4 space-y-3 text-fg-muted">
            {p.body
              .replace(/^#+\s.*\n?/gm, '')
              .split(/\n{1,}/)
              .filter(Boolean)
              .map((line, i) => (
                <p
                  key={i}
                  dangerouslySetInnerHTML={{
                    __html: line
                      .replace(/\*\*(.+?)\*\*/g, '<strong class="text-fg">$1</strong>')
                      .replace(/_(.+?)_/g, '<em>$1</em>'),
                  }}
                />
              ))}
          </div>
        </article>
      ))}
    </div>
  );
}

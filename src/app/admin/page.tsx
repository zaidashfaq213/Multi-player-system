import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Stat } from '@/components/ui/stat';
import { getAdminMetrics } from '@/server/admin/metrics';
import { formatRelative } from '@/lib/utils';

export const metadata: Metadata = { title: 'Admin dashboard' };

export default async function AdminDashboardPage() {
  const m = await getAdminMetrics();
  const delta =
    m.registrationsYesterday === 0
      ? null
      : Math.round(
          ((m.registrationsToday - m.registrationsYesterday) / m.registrationsYesterday) * 100,
        );
  const pct = m.seatsTotal ? Math.round((m.seatsFilled / m.seatsTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-bold uppercase">Dashboard</h1>
        <Badge tone="accent">Milestone 1 · Foundation</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Registered users" value={m.totalUsers} delta={`${m.verifiedUsers} verified`} />
        <Stat
          label="Active now"
          value={m.activeSessions}
          delta="sessions active in the last 15 min"
        />
        <Stat
          label="Registrations today"
          value={m.registrationsToday}
          delta={
            delta === null
              ? `${m.registrationsYesterday} yesterday`
              : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs yesterday`
          }
        />
        <Stat
          label="Live competitions"
          value={m.liveCompetitions}
          delta="competition engine arrives in M2"
          accent
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            eyebrow="System"
            title="Audit trail"
            action={
              <Link href="#" aria-disabled className="text-[12px] text-accent opacity-60">
                Full log · M5
              </Link>
            }
          />
          <CardBody className="p-0">
            {m.recentAudit.length === 0 ? (
              <p className="px-5 py-6 text-sm text-fg-muted">No events yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {m.recentAudit.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.actorType === 'admin' ? 'bg-accent' : a.actorType === 'system' ? 'bg-success' : 'bg-info'}`}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p>
                        <strong>{a.actor}</strong>{' '}
                        <span className="font-mono text-[12px] text-fg-muted">{a.action}</span>
                        {a.targetType ? (
                          <span className="text-fg-muted"> · {a.targetType}</span>
                        ) : null}
                      </p>
                      {a.reason ? <p className="text-[12px] text-fg-muted">“{a.reason}”</p> : null}
                    </div>
                    <span className="label-caps whitespace-nowrap">
                      {formatRelative(a.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardBody>
              <p className="label-caps">Club capacity</p>
              <div className="mt-2 flex items-baseline justify-between">
                <p className="mono-num text-sm">
                  {m.seatsFilled} / {m.seatsTotal} seats filled
                </p>
                <p className="mono-num text-sm text-accent">{pct}%</p>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-[12px] text-fg-muted">
                {m.clubs} clubs provisioned · rosters open in M2
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader eyebrow="Quick actions" title="Manage" />
            <CardBody className="space-y-2 text-sm">
              <Link
                href="/admin/users"
                className="block rounded-md border border-border px-3 py-2 hover:border-accent"
              >
                Users — search, roles, suspensions
              </Link>
              <Link
                href="/api/v1/docs"
                className="block rounded-md border border-border px-3 py-2 hover:border-accent"
              >
                API documentation (Swagger)
              </Link>
              <Link
                href="/api/v1/health"
                className="block rounded-md border border-border px-3 py-2 hover:border-accent"
              >
                System health
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

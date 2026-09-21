'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api';
import type { PaginatedResponse, UserProfile } from '@/shared/api';
import { UserRole, UserStatus } from '@/shared/enums';

type Action =
  'club_admin' | 'player' | 'suspend' | 'ban' | 'restore' | 'revoke' | 'verify' | 'credit' | 'copy';

const actionLabel: Record<Action, string> = {
  club_admin: 'Make Club Admin',
  player: 'Demote to Player',
  suspend: 'Suspend',
  ban: 'Ban',
  restore: 'Restore',
  revoke: 'Sign out all devices',
  verify: 'Verify email',
  credit: 'Credit / debit wallet',
  copy: 'Copy user ID',
};

function statusTone(status: UserStatus) {
  return status === UserStatus.ACTIVE
    ? 'success'
    : status === UserStatus.SUSPENDED
      ? 'info'
      : 'danger';
}

/** R13.1 subset + R02.9 / R02.11 / R13.3 actions. Every action prompts for a mandatory reason. */
export function UsersTable() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const limit = 25;

  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('q', search);
  if (role) params.set('role', role);
  if (status) params.set('status', status);

  const users = useQuery({
    queryKey: ['admin-users', params.toString()],
    queryFn: () => api<PaginatedResponse<UserProfile>>(`/admin/users?${params}`),
  });

  const act = useMutation({
    mutationFn: async ({ user, action }: { user: UserProfile; action: Action }) => {
      if (action === 'copy') {
        await navigator.clipboard.writeText(user.id);
        return;
      }
      if (action === 'credit') {
        const amount = window.prompt(
          `Amount in dollars for ${user.username} (negative to debit):`,
          '25',
        );
        if (!amount || Number.isNaN(Number(amount)) || Number(amount) === 0)
          throw new Error('Enter a non-zero amount.');
        const reason = window.prompt('Reason (audit log):');
        if (!reason || reason.trim().length < 3)
          throw new Error('A reason of at least 3 characters is required.');
        return api(`/admin/users/${user.id}/wallet`, {
          method: 'POST',
          body: { amountMinor: Math.round(Number(amount) * 100), reason: reason.trim() },
        });
      }
      const reason = window.prompt(
        `${actionLabel[action]} — ${user.username}\n\nReason (recorded in the audit log):`,
      );
      if (!reason || reason.trim().length < 3)
        throw new Error('A reason of at least 3 characters is required.');
      const body = { reason: reason.trim() };
      switch (action) {
        case 'club_admin':
        case 'player':
          return api(`/admin/users/${user.id}/role`, {
            method: 'PATCH',
            body: { role: action, reason: body.reason },
          });
        case 'revoke':
          return api(`/admin/users/${user.id}/sessions`, { method: 'DELETE', body });
        case 'verify':
          return api(`/admin/users/${user.id}/verify-email`, { method: 'POST', body });
        default:
          return api(`/admin/users/${user.id}/${action}`, { method: 'POST', body });
      }
    },
    onSuccess: (_d, { action }) => {
      toast.success(`${actionLabel[action]} — done.`);
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) =>
      toast.error(err instanceof ApiClientError ? err.message : (err as Error).message),
  });

  const total = users.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <div className="relative min-w-60 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle"
            aria-hidden
          />
          <Input
            className="pl-9"
            placeholder="Search username, email, display name…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search users"
          />
        </div>
        <Select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          aria-label="Role filter"
          className="w-40"
        >
          <option value="">All roles</option>
          <option value={UserRole.PLAYER}>Player</option>
          <option value={UserRole.CLUB_ADMIN}>Club Admin</option>
          <option value={UserRole.PLATFORM_ADMIN}>Platform Admin</option>
        </Select>
        <Select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Status filter"
          className="w-36"
        >
          <option value="">All statuses</option>
          <option value={UserStatus.ACTIVE}>Active</option>
          <option value={UserStatus.SUSPENDED}>Suspended</option>
          <option value={UserStatus.BANNED}>Banned</option>
        </Select>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {['User', 'Email', 'Role', 'Status', 'Verified', 'Joined', ''].map((h) => (
                <th key={h} className="label-caps px-4 py-3 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-fg-muted">
                  Loading…
                </td>
              </tr>
            ) : users.data?.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-fg-muted">
                  No users match.
                </td>
              </tr>
            ) : (
              users.data?.items.map((u) => (
                <tr key={u.id} className="hover:bg-surface-2/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.displayName} src={u.avatarThumbUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{u.displayName}</p>
                        <p className="truncate text-[12px] text-fg-muted">@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{u.email}</td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        u.role === UserRole.PLATFORM_ADMIN
                          ? 'accent'
                          : u.role === UserRole.CLUB_ADMIN
                            ? 'info'
                            : 'neutral'
                      }
                    >
                      {u.role.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(u.status)}>{u.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{u.emailVerified ? 'Yes' : 'No'}</td>
                  <td className="mono-num px-4 py-3 text-fg-muted">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    {u.role !== UserRole.PLATFORM_ADMIN ? (
                      <Select
                        aria-label={`Actions for ${u.username}`}
                        className="h-8 w-44 text-[13px]"
                        value=""
                        disabled={act.isPending}
                        onChange={(e) => {
                          const action = e.target.value as Action | '';
                          if (action) act.mutate({ user: u, action });
                        }}
                      >
                        <option value="">Actions…</option>
                        {u.role === UserRole.PLAYER ? (
                          <option value="club_admin">{actionLabel.club_admin}</option>
                        ) : (
                          <option value="player">{actionLabel.player}</option>
                        )}
                        {!u.emailVerified ? (
                          <option value="verify">{actionLabel.verify}</option>
                        ) : null}
                        <option value="credit">{actionLabel.credit}</option>
                        <option value="copy">{actionLabel.copy}</option>
                        <option value="revoke">{actionLabel.revoke}</option>
                        {u.status === UserStatus.ACTIVE ? (
                          <>
                            <option value="suspend">{actionLabel.suspend}</option>
                            <option value="ban">{actionLabel.ban}</option>
                          </>
                        ) : (
                          <option value="restore">{actionLabel.restore}</option>
                        )}
                      </Select>
                    ) : (
                      <span className="label-caps">protected</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-fg-muted">
        <p>
          {total} user{total === 1 ? '' : 's'}
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="mono-num">
            {page} / {pages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

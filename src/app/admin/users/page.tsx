import type { Metadata } from 'next';
import { UsersTable } from '@/components/admin/users-table';

export const metadata: Metadata = { title: 'Users' };

export default function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h1 font-bold uppercase">Users</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Roles, verification, suspensions and device sessions. Every action requires a reason and
          is written to the immutable audit log.
        </p>
      </div>
      <UsersTable />
    </div>
  );
}

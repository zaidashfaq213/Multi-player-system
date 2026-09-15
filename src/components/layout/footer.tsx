import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-[13px] text-fg-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          © {new Date().getFullYear()} A — Z Club League. Competition + Teamwork + Skill +
          Community.
        </p>
        <nav className="flex gap-4" aria-label="Footer">
          <Link href="/rules" className="hover:text-fg">
            Rules
          </Link>
          <Link href="/api/v1/docs" className="hover:text-fg">
            API
          </Link>
        </nav>
      </div>
    </footer>
  );
}

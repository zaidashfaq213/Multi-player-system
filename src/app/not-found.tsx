import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <p className="label-caps">404</p>
      <h1 className="mt-2 text-h1 font-bold">That page is not on the table</h1>
      <p className="mt-2 max-w-sm text-fg-muted">The link may be old, or the page has moved.</p>
      <Link href="/" className="mt-6">
        <Button variant="secondary">Back to home</Button>
      </Link>
    </main>
  );
}

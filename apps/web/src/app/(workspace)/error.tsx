'use client';

import { useEffect } from 'react';
import { LoadError } from '@/components/ui/load-error';

export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('Workspace route failed', error); }, [error]);
  return <div className="min-h-[60vh]"><LoadError title="This workspace page could not be opened" message="The page encountered an unexpected error. Try again, or return to the dashboard." backHref="/dashboard" backLabel="Dashboard" onRetry={reset} /></div>;
}

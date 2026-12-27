import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function WorkspaceNotFound() {
  return <Card className="mx-auto mt-8 max-w-2xl p-6 text-center sm:p-10">
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-700"><FileQuestion size={26} aria-hidden="true" /></span>
    <h1 className="mt-5 text-xl font-semibold text-slate-900">Page not found</h1>
    <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">This workspace page may have moved, or its address may be incorrect.</p>
    <Button asChild className="mt-6"><Link href="/dashboard">Return to dashboard</Link></Button>
  </Card>;
}

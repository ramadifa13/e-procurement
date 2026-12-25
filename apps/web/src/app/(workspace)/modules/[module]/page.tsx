import { notFound } from 'next/navigation';
import { section } from '@/lib/modules';
import { RecordList } from '@/components/record-list';
export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) { const { module } = await params; const current = section(module); if (!current) notFound(); return <RecordList module={current.slug} title={current.label} />; }

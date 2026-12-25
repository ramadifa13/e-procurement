import { notFound } from 'next/navigation';
import { section } from '@/lib/modules';
import { RecordForm } from '@/components/record-form';
export default async function NewRecordPage({ params }: { params: Promise<{ module: string }> }) { const { module } = await params; const current = section(module); if (!current) notFound(); return <RecordForm module={current.slug} title={current.label} />; }

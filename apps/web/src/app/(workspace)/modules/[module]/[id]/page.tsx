import { notFound } from 'next/navigation';
import { section } from '@/lib/modules';
import { RecordDetail } from '@/components/record-detail';
export default async function RecordDetailPage({ params }: { params: Promise<{ module: string; id: string }> }) { const { module, id } = await params; const current = section(module); if (!current) notFound(); return <RecordDetail module={current.slug} id={id} title={current.label} />; }

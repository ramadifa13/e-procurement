import { RecordDetail } from '@/components/record-detail';
import { ContractPanel } from '@/components/contract-panel';
export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <><RecordDetail module="contracts" id={id} title="Contracts" /><ContractPanel id={id} /></>; }

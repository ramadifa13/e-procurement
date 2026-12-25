export const sections = [
  { slug: 'planning', label: 'Procurement Planning', group: 'Procurement' },
  { slug: 'requisitions', label: 'Purchase Requisitions', group: 'Procurement' },
  { slug: 'rfqs', label: 'E-Sourcing & RFQ', group: 'Sourcing' },
  { slug: 'tenders', label: 'E-Tendering', group: 'Sourcing' },
  { slug: 'evaluations', label: 'Bid Evaluation', group: 'Sourcing' },
  { slug: 'orders', label: 'Purchase Orders', group: 'Fulfillment' },
  { slug: 'contracts', label: 'Contracts', group: 'Fulfillment' },
  { slug: 'receipts', label: 'Goods & Service Receipt', group: 'Fulfillment' },
  { slug: 'invoices', label: 'Invoices', group: 'Finance' },
  { slug: 'performance', label: 'Vendor Performance', group: 'Finance' },
] as const;
export type ModuleSlug = (typeof sections)[number]['slug'];
export const section = (slug: string) => sections.find((item) => item.slug === slug);

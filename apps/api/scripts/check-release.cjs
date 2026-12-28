// Run only against a disposable, migrated local PostgreSQL database.
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const target = new URL(process.env.DATABASE_URL);
assert.equal(target.hostname, '127.0.0.1');
assert.equal(process.env.DISPOSABLE_DB, 'YES');
const { prisma: db, Role } = require('@eproc/database');
const { createApp } = require('../dist/bootstrap');
const prefix = randomUUID();
const users = {};
const auth = http.createServer((req, res) => {
  const id = users[req.headers.authorization?.slice(7)];
  res.writeHead(id ? 200 : 401, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id }));
});
let app;
async function run() {
  auth.listen(0, '127.0.0.1');
  await once(auth, 'listening');
  process.env.SUPABASE_URL = 'http://127.0.0.1:' + auth.address().port;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
  const divisionId = (await db.division.create({ data: { code: prefix, name: prefix } })).id;
  const vendorId = (await db.vendor.create({ data: { name: prefix, email: prefix+'@example.test', status: 'APPROVED' } })).id;
  for (const role of Object.values(Role)) {
    users[role] = randomUUID();
    await db.userProfile.create({ data: { id: users[role], role, name: role, email: role+prefix+'@example.test', divisionId, vendorId: role === 'VENDOR' ? vendorId : null } });
  }
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl() + '/api/';
  async function call(role, path, status, body) {
    const response = await fetch(base+path, {
      method: body ? 'POST' : 'GET', body: JSON.stringify(body),
      headers: { Authorization: 'Bearer '+role, 'Content-Type': 'application/json' },
    });
    const data = await response.json();
    assert.equal(response.status, status, role+' '+path+' '+response.status+' '+JSON.stringify(data).slice(0,200));
    return data;
  }
  const modules = 'planning requisitions rfqs tenders evaluations orders contracts receipts invoices performance'.split(' ');
  const grants = {
    SUPER_ADMIN: '0123456789', REQUESTER: '01', PROCUREMENT_OFFICER: '0123456789',
    PROCUREMENT_MANAGER: '012345689', TENDER_COMMITTEE: '134', FINANCE: '01578',
    WAREHOUSE: '57', LEGAL: '56', MANAGEMENT: '01345689', AUDITOR: '0123456789', VENDOR: '23568',
  };
  for (const role of Object.values(Role)) {
    for (const [i, name] of modules.entries()) await call(role, 'records/'+name, grants[role].includes(String(i)) ? 200 : 403);
  }
  console.log('110 module reads passed');
  const otherVendor = await db.vendor.create({ data: { name: prefix+'2', email: prefix+'2@example.test', status: 'APPROVED' } });
  users.OTHER = randomUUID();
  await db.userProfile.create({ data: { id: users.OTHER, role: 'VENDOR', name: 'Other', email: 'other'+prefix+'@example.test', vendorId: otherVendor.id } });
  const budget = await db.budget.create({ data: { divisionId, year: 2026, source: prefix, allocation: 100, committed: 100 } });
  const order = await db.procurementRecord.create({ data: {
    number: prefix, type: 'orders', title: prefix, status: 'APPROVED', ownerId: users.PROCUREMENT_OFFICER,
    vendorId, divisionId, budgetId: budget.id, amount: 100, reservedAmount: 100,
    lines: { create: { description: prefix, unit: 'pc', quantity: 2, unitPrice: 50 } },
  }, include: { lines: true } });
  const receipts = 'fulfillment/orders/'+order.id+'/receipts';
  const receipt = { lineId: order.lines[0].id, quantity: 1, accepted: true };
  await call('WAREHOUSE', receipts, 201, receipt);
  const invoices = 'fulfillment/invoices';
  const input = { orderId: order.id, number: prefix, amount: 100, dueAt: new Date() };
  await call('VENDOR', invoices, 400, { ...input, amount: 0.001 });
  await call('OTHER', receipts, 403);
  await call('OTHER', invoices, 403, input);
  await call('VENDOR', invoices, 400, { ...input, amount: 1e-8 });
  await call('VENDOR', invoices, 201, { ...input, number: prefix+'dup', amount: 1 });
  await call('VENDOR', invoices, 409, { ...input, number: prefix+'dup', amount: 1 });
  await db.invoice.update({ where: { number: prefix+'dup' }, data: { status: 'CANCELLED' } });
  const invoice = await call('VENDOR', invoices, 201, input);
  await call('VENDOR', invoices, 409, { ...input, number: prefix+'2', amount: 0.01 });
  const path = invoices+'/'+invoice.id+'/';
  await call('OTHER', invoices+'/'+invoice.id, 403);
  await call('VENDOR', invoices+'/'+invoice.id, 200);
  const attach = purpose => db.document.create({ data: { purpose, invoiceId: invoice.id, name: 'sample.pdf', storagePath: randomUUID(), mimeType: 'application/pdf', size: 1 } });
  await call('FINANCE', path+'verify', 400, {});
  await attach('INVOICE');
  await call('FINANCE', path+'verify', 409, {});
  await call('WAREHOUSE', receipts, 201, receipt);
  await call('WAREHOUSE', receipts, 409, receipt);
  await call('FINANCE', path+'verify', 201, {});
  await call('MANAGEMENT', path+'approve', 201, {});
  const payment = { paymentReference: prefix };
  await call('FINANCE', path+'paid', 400, payment);
  await attach('PAYMENT_PROOF');
  await db.budget.update({ where: { id: budget.id }, data: { committed: '99.99' } });
  await call('FINANCE', path+'paid', 409, payment);
  await db.budget.update({ where: { id: budget.id }, data: { committed: 100 } });
  await call('FINANCE', path+'paid', 201, payment);
  await call('FINANCE', path+'paid', 409, payment);
  const final = await db.budget.findUniqueOrThrow({ where: { id: budget.id } });
  assert(final.spent.eq(100) && final.committed.eq(0));
  assert.equal(await db.auditLog.count({ where: { entityId: invoice.id, action: 'MARK_INVOICE_PAID' } }), 1);
  console.log('Receipt, invoice, payment and audit checks passed');
}
run().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await app?.close();
  auth.close();
  await db.$disconnect();
});

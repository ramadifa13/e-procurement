import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const [mode, archiveArgument] = process.argv.slice(2);
if (!['backup', 'restore'].includes(mode) || !archiveArgument) {
  throw new Error('Usage: node scripts/storage-archive.mjs backup|restore <archive-directory>');
}
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
const projectRef = new URL(url).hostname.split('.')[0];
if (mode === 'restore' && (process.env.TARGET_ISOLATED_TEST !== 'YES' || process.env.RESTORE_APPROVED_PROJECT_REF !== projectRef)) {
  throw new Error('Restore requires TARGET_ISOLATED_TEST=YES and RESTORE_APPROVED_PROJECT_REF matching the isolated target project');
}

const archive = resolve(archiveArgument);
const bucket = 'procurement-documents';
const storage = createClient(url, key, { auth: { persistSession: false } }).storage.from(bucket);
const checksum = bytes => createHash('sha256').update(bytes).digest('hex');
function localPath(objectPath) {
  if (!objectPath || objectPath.startsWith('/') || objectPath.split('/').some(part => !part || part === '.' || part === '..' || part.includes('\\'))) throw new Error('Unsafe Storage path');
  const result = resolve(archive, 'objects', objectPath);
  if (!result.startsWith(`${resolve(archive, 'objects')}${sep}`)) throw new Error('Unsafe Storage path');
  return result;
}

async function listObjects(prefix = '') {
  const results = [];
  for (let offset = 0;; offset += 100) {
    const { data, error } = await storage.list(prefix, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    for (const item of data ?? []) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id) results.push(path);
      else results.push(...await listObjects(path));
    }
    if ((data ?? []).length < 100) break;
  }
  return results;
}

if (mode === 'backup') {
  await mkdir(archive, { recursive: true, mode: 0o700 });
  const objects = [];
  for (const path of await listObjects()) {
    const { data, error } = await storage.download(path);
    if (error || !data) throw error ?? new Error(`Unable to download ${path}`);
    const bytes = Buffer.from(await data.arrayBuffer());
    const destination = localPath(path);
    await mkdir(resolve(destination, '..'), { recursive: true, mode: 0o700 });
    await writeFile(destination, bytes, { mode: 0o600 });
    objects.push({ path, size: bytes.length, sha256: checksum(bytes), contentType: data.type || 'application/octet-stream' });
  }
  const manifest = { bucket, projectRef, createdAt: new Date().toISOString(), objects };
  await writeFile(resolve(archive, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  process.stdout.write(`Archived ${objects.length} private Storage objects.\n`);
} else {
  const manifest = JSON.parse(await readFile(resolve(archive, 'manifest.json'), 'utf8'));
  if (manifest.bucket !== bucket || !Array.isArray(manifest.objects)) throw new Error('Invalid archive manifest');
  if (manifest.projectRef === projectRef) throw new Error('Restore target must differ from backup source');
  for (const item of manifest.objects) {
    const bytes = await readFile(localPath(item.path));
    if (bytes.length !== item.size || checksum(bytes) !== item.sha256) throw new Error(`Archive checksum mismatch: ${item.path}`);
    const { error } = await storage.upload(item.path, bytes, { contentType: item.contentType, upsert: false });
    if (error) throw error;
  }
  process.stdout.write(`Restored ${manifest.objects.length} private Storage objects.\n`);
}

import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
export const runtimeDir = resolve(process.env.RUNTIME_DIR || '.runtime');
export async function readState(name, fallback = null) {
  try { return JSON.parse(await readFile(resolve(runtimeDir, `${name}.json`), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
export async function writeState(name, data) {
  await mkdir(runtimeDir, { recursive: true });
  const path = resolve(runtimeDir, `${name}.json`);
  await writeFile(path + '.tmp', JSON.stringify(data, null, 2), { mode: 0o600 });
  await rename(path + '.tmp', path);
}

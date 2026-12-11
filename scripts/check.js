import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
for (const dir of ['src/API', 'src/Frontend', 'src/Backend', 'src/shared', 'scripts', 'tests']) {
  for (const file of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const result = spawnSync(process.execPath, ['--check', `${dir}/${file}`], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status || 1);
  }
}
console.log('Syntax checks passed.');

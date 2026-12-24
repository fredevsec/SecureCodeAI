import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const node = (args, opcoes = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', ...opcoes });
export const instalar = (...args) => node([path.join(REPO, 'instalar.mjs'), ...args]);

export function pasta(t) {
  const p = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'securecode-')));
  t.after(() => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5 }));
  return p;
}
export function git(p, ...args) {
  return execFileSync('git', ['-c', 'user.name=Teste', '-c', 'user.email=teste@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: p, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
export function projeto(t, ...opcoes) {
  const p = pasta(t);
  git(p, 'init', '-q', '-b', 'main');
  const r = instalar(p, ...opcoes);
  if (r.status !== 0) throw new Error(r.stderr);
  return p;
}
export function por(p, nome, texto) {
  fs.mkdirSync(path.dirname(path.join(p, nome)), { recursive: true });
  fs.writeFileSync(path.join(p, nome), texto);
}
// Segredos falsos montados em partes, para este repositório não parecer ter um vazamento.
export const FALSO = {
  aws: ['AK', 'IA', 'ABCDEFGHIJKLMNOP'].join(''),
  github: ['gh', 'p_', 'a1B2c3D4e5'.repeat(4)].join(''),
  pem: ['-----BEGIN RSA', ' PRIVATE KEY-----'].join(''),
};

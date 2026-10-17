import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface TestCerts {
  /** CA that signed the server cert. */
  ca: string;
  /** An unrelated CA, for the wrong-CA case. */
  otherCa: string;
  /** Server cert for DNS:localhost only, so connecting to 127.0.0.1 fails verify-full. */
  cert: string;
  key: string;
}

/** Throwaway certs made with openssl at test time, so no private key is ever committed. */
export function makeTestCerts(): TestCerts {
  const dir = mkdtempSync(join(tmpdir(), 'postwoman-tls-'));
  const p = (name: string) => join(dir, name);
  const openssl = (...args: string[]) => execFileSync('openssl', args, { stdio: 'pipe' });
  for (const name of ['ca', 'other-ca']) {
    openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=Postwoman test ${name}`,
      '-keyout', p(`${name}.key`), '-out', p(`${name}.pem`));
  }
  openssl('req', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=localhost', '-keyout', p('server.key'), '-out', p('server.csr'));
  writeFileSync(p('ext.cnf'), 'subjectAltName=DNS:localhost\n');
  openssl('x509', '-req', '-in', p('server.csr'), '-CA', p('ca.pem'), '-CAkey', p('ca.key'), '-CAcreateserial',
    '-days', '1', '-extfile', p('ext.cnf'), '-out', p('server.crt'));
  return { ca: p('ca.pem'), otherCa: p('other-ca.pem'), cert: p('server.crt'), key: p('server.key') };
}

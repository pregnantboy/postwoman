# Database CA files

The pool trusts only the file `DB_SSL_ROOT_CERT` names (`packages/core/src/db/client.ts`). The image has no system CA
bundle, so each database's root goes here. The Dockerfile makes this folder readable by the app user.

| File | For | Source |
|---|---|---|
| `rds-ap-southeast-1-bundle.pem` | Aurora in AWS (infra.md §1) | AWS RDS trust store, ap-southeast-1 bundle |
| `neon-root.pem` | The Vercel demo's Neon database (S-159, S-166, D-228) | Let's Encrypt: ISRG Root X1 and ISRG Root X2, from letsencrypt.org. The owner commits it (see below) |

## `neon-root.pem`

Two self-signed roots, and no leaf or intermediate certificate:

| Root | SHA-256 fingerprint |
|---|---|
| ISRG Root X1 | `96:BC:EC:06:26:49:76:F3:74:60:77:9A:CF:28:C5:A7:CF:E8:A3:C0:AA:E1:1A:8F:FC:EE:05:C0:BD:DF:08:C6` |
| ISRG Root X2 | `69:72:9B:8E:15:A8:6E:FC:17:7A:57:AF:B7:17:1D:FC:64:AD:D2:8C:2F:CA:8C:F1:50:7E:34:45:3C:CB:14:70` |

- **The chain Neon sends** (host `ep-bold-band-bif4f8ji.c-5.ap-southeast-1.aws.neon.tech`, read on 2026-12-21): the
  leaf `*.c-5.ap-southeast-1.aws.neon.tech`, then Let's Encrypt `YE1`, then `ISRG Root YE` cross-signed by ISRG Root X2,
  then ISRG Root X2 cross-signed by ISRG Root X1.
- **Why both:** the chain ends at X1 today. X2 keeps it working if Neon stops sending the X2-by-X1 cross-sign.
- **How they were checked:** downloaded from `https://letsencrypt.org/certs/isrgrootx1.pem` and
  `https://letsencrypt.org/certs/isrg-root-x2.pem`, and their fingerprints compared with the same roots in macOS's system
  root store. Both matched. Then, with each root alone:
  - `openssl s_client -starttls postgres -connect <host>:5432 -servername <host> -verify_hostname <host> -verify_return_error -CAfile <root> -no-CApath -no-CAstore`
    printed `Verification: OK`;
  - the app's pg client (`ssl: { ca, rejectUnauthorized: true }`) with a made-up user got past TLS to
    `28P01 password authentication failed`. The RDS bundle failed at TLS, as it should.
- **To add or renew it** (the owner, from the repo root; it ships inside the demo image, so a new image and pin follow,
  `docs/vercel-demo.md` step 6):
  ```sh
  curl -sS https://letsencrypt.org/certs/isrgrootx1.pem https://letsencrypt.org/certs/isrg-root-x2.pem > packages/core/certs/neon-root.pem
  for i in 1 2; do openssl x509 -noout -subject -fingerprint -sha256; done < packages/core/certs/neon-root.pem
  git add packages/core/certs/neon-root.pem
  git commit -m "build: Neon root CAs (ISRG Root X1, X2) for the demo (S-166)" -- packages/core/certs/neon-root.pem
  ```
  The fingerprints printed must match the table. Then `psql "host=<host> dbname=<db> user=server_user sslmode=verify-full sslrootcert=packages/core/certs/neon-root.pem"`
  connects.

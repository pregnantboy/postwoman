# Database CA files

The pool trusts only the file `DB_SSL_ROOT_CERT` names (`packages/core/src/db/client.ts`). The image has no system CA
bundle, so each database's root goes here. The Dockerfile makes this folder readable by the app user.

| File | For | Source |
|---|---|---|
| `rds-ap-southeast-1-bundle.pem` | Aurora in AWS (infra.md §1) | AWS RDS trust store, ap-southeast-1 bundle |
| `neon-root.pem` | The Vercel demo's Neon database (S-159, S-166) | **Not added yet.** Placeholder until the owner gives the Neon host |

To add `neon-root.pem` (step 6 in `docs/vercel-demo.md`). It ships inside the demo image, so a new image and pin follow:
1. `openssl s_client -starttls postgres -connect <neon host>:5432 -showcerts </dev/null` and read the last certificate's
   issuer: that is the root.
2. Download that root's PEM from its owner's own site (not from the chain the server sent), and save it as `neon-root.pem`.
3. Check it: `psql "host=<neon host> dbname=<db> user=<user> sslmode=verify-full sslrootcert=packages/core/certs/neon-root.pem"`
   connects.

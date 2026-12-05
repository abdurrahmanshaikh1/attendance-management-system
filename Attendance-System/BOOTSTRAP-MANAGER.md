# First Manager bootstrap

The web app registers and verifies the account normally. Register with the intended email, finish the signed verification link from that mailbox, then sign out. The demo seed is for demo data. It sets verification programmatically and does not belong in this procedure.

Confirm the live Render service and active deployment, and privately match its effective MongoDB cluster and database to Atlas. Use the reviewed backend checkout with its normal dependencies installed and the confirmed service connection supplied through the process environment. The CLI does not load a local `.env`. The database argument must match the database selected by the connection. Database names can be reused across clusters, so the name check does not replace verifying the Render target. Writes require an Atlas replica set or another MongoDB deployment with transaction support.

From `Attendance-System`, replace `CONFIRMED_DATABASE` and `OWNER_EMAIL` with the verified values:

```sh
node scripts/bootstrap-manager.js --check CONFIRMED_DATABASE OWNER_EMAIL
```

This check only reads. Obtain explicit approval for the exact database, verified account, and Manager grant before running:

```sh
node scripts/bootstrap-manager.js --apply CONFIRMED_DATABASE OWNER_EMAIL
```

The transaction assigns only the Manager role to the existing verified, unassigned account and records the operation in `bootstrapoperations`. It creates the Manager role definition if needed. An existing Manager, prior bootstrap, duplicate account, sample account, assigned role, or active membership authorization blocks the grant. No HTTP endpoint, web-server restart, or persistent configuration flag is required. If running from a build of the service, that build must first include this script. Alternatively, run the reviewed checkout from an authorized host that can already connect to the confirmed database.

Sign in again and open the Manager dashboard and Users page. Check that the role is Manager. For Google sign-in, choose the same verified mailbox.

To reverse a completed grant, obtain approval for the rollback and use the same reviewed version, database, and account:

```sh
node scripts/bootstrap-manager.js --rollback CONFIRMED_DATABASE OWNER_EMAIL
```

The rollback restores the prior unset or null role field and leaves the account, email verification, audit record, and role definitions intact. It refuses to touch a different account or an account whose current role differs from the recorded grant. Keep the audit record. The bootstrap stays consumed after rollback.

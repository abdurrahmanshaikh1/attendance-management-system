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

## Add Admin access to the Manager account

The Admin role opens the reserved Admin dashboard. This application currently has no Admin-only backend API routes. The Manager dashboard and attendance APIs continue to use the Manager role.

Deploy the backend and frontend from the reviewed multi-role version before granting access. Confirm the exact running Render database and the intended account. The account must already be verified through the application and have Manager as its primary role. If that account has no role yet, use the first-Manager procedure above under its own approval. Keep Manager as the primary role so sign-in still opens the Manager workspace.

From the reviewed Attendance-System checkout, with the verified connection supplied through the process environment:

    node scripts/manage-secondary-role.js --check CONFIRMED_DATABASE OWNER_EMAIL

The check does not write. Obtain explicit approval to add Admin to this account in this database. Then run:

    node scripts/manage-secondary-role.js --grant CONFIRMED_DATABASE OWNER_EMAIL

The grant changes only the account's secondary role field and creates the reserved Admin role definition if needed. It never creates an account or changes email verification. The Manager-facing role assignment UI cannot grant Admin or change the primary role of a dual-role account.

After the grant, sign in as the verified owner. On the Manager dashboard, open the account menu and choose Open Admin dashboard. Confirm the Admin dashboard links back to Manager, and verify normal Manager-only operations and denial of Teacher-only and Student-only operations. For example, the authenticated role list endpoint GET /api/role should succeed and the Teacher course endpoint GET /api/course/mycourses should be denied. Sign out after verifying both dashboards.

To roll back the grant, obtain approval for removal and run:

    node scripts/manage-secondary-role.js --revoke CONFIRMED_DATABASE OWNER_EMAIL

This unsets only the matching secondary role and preserves Manager access. Existing sessions read live roles on the next authorized request. Leave both role definitions intact. If rolling back the application deployment too, revoke the secondary grant first.

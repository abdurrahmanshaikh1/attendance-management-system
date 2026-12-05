# Attendance Management System

The Express API and Next.js frontend use MongoDB for academic data and Redis for login sessions and email jobs. Use Node.js 22.13 or newer in the 22.x release line.

## Run locally

1. Start MongoDB on port 27017 and Redis on port 6379.
2. In `Attendance-System`, create a local `.env` if needed. Set `MONGO_URI` to your development database and use distinct, randomly generated `JWT_SECRET` and `REFRESH_SECRET` values, then run `npm ci` and `npm start`. The API defaults to port 5000.
3. In `Attendance-System-Frontend`, run `npm ci` and `npm run dev`. Open [the local app](http://localhost:3000). Set `API_BASE_URL` in the frontend environment when the API runs at a different URL.

The frontend proxies API requests through the site origin. Set backend `FRONTEND_URL` to the origin users open in their browsers. Use HTTPS for a deployed frontend so browsers permit camera access and accept secure session cookies.

## Demo accounts

Run the seed against the intended development database. In PowerShell, enter the initial demo password at the prompt. The script creates Manager, Teacher, and Student accounts, updates the roles and verification flags of existing accounts, and preserves existing password hashes.

```powershell
$env:DEMO_ACCOUNT_PASSWORD = Read-Host 'Demo password' -MaskInput
npm run seed:demo
Remove-Item Env:DEMO_ACCOUNT_PASSWORD
```

On Windows PowerShell 5.1, use PowerShell 7 for the masked prompt. The demo roles use fictional addresses under `attendance.example.test` and are intended for local development.

A Manager creates the semester, classes, courses, enrollments, and timetable. A Teacher opens an attendance session for an assigned lecture. The demo Student can enroll their face under **Profile**, then use the classroom QR code, camera, and location to check in. The Student can view completed lecture history.

## Integrations

- **Brevo** requires `BREVO_API_KEY` and an active verified `BREVO_SENDER_EMAIL`. Verification, password reset and attendance emails run through BullMQ. Password reset links expire after 30 minutes. A completed reset invalidates earlier login sessions and unused reset links for the account.
- **Google OAuth** requires `CLIENT_ID` and `CLIENT_SECRET`. With the default local setup, register `http://localhost:3000/auth/google/callback`. Google sign-in links verified institutional or Gmail identities to existing verified accounts.
- **Face verification** loads models from the frontend checkout when both repositories are next to each other. A separately deployed backend loads them from `FRONTEND_URL/models`. It compares the submitted image against the enrolled face descriptor. Browser-supplied location and face matching do not provide device attestation or liveness detection.

## Verify

Run `npm test` in the backend with both local services running. Use a local MongoDB replica set (a single-node replica set is enough) because verification and Manager demotions use transactions. It uses a disposable MongoDB database and isolated Redis sessions. It checks seeding, login, refresh, logout, role and resource access, academic setup, attendance history, and server-side face inference. Run `npm run build` in the frontend to check the production build.

## People and roles

The API ensures the Manager, Teacher, Student and Admin role definitions at startup. It uses the configured `MONGO_URI`, preserves existing role IDs and descriptions, and leaves account roles untouched. Use a MongoDB replica set or Atlas for the application database. Existing Admin secondary access continues to be managed through the reserved Admin workflow.

Managers can preview and confirm batches of up to 100 Student or Teacher addresses. Students receive the selected class enrollment when their account is verified. New registrations require the signed email link and the registration password. Existing reviewed accounts retain their claim flow. A verified but unapproved signup remains pending until a Manager or Teacher with the appropriate permissions assigns a role.

Removing an authorization revokes future claims and keeps the record for history. To revoke the role of an account that already registered, remove the role in People. Role changes invalidate the account's existing sessions.

## Production hosting

| Service | Repository root | Build command | Start command |
| --- | --- | --- | --- |
| Render Node web service | `Attendance-System` | `npm ci` | `npm start` |
| Vercel Next.js project | `Attendance-System-Frontend` | `npm run build` | Managed by Vercel |

Use Node.js 22 on both platforms. The root `render.yaml` creates the API and private Key Value instance in Singapore, configures the `/health` check and generates both JWT secrets. The endpoint returns HTTP 200 when MongoDB and Redis are connected and HTTP 503 otherwise.

In Render, set `NODE_VERSION` to 22 and `NODE_ENV` to production, set `FRONTEND_URL` to the canonical HTTPS Vercel origin, and configure these values in the service dashboard.

- `MONGO_URI` points to the intended MongoDB Atlas database. Grant the Atlas database user access to that database and allow the Render service's outbound IP ranges in Atlas.
- `REDIS_URL` uses the Key Value instance's private connection string. The Blueprint sets it automatically. The `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD` and `REDIS_TLS` settings remain available for local or independently managed Redis.
- `JWT_SECRET` and `REFRESH_SECRET` are distinct random secrets. `REFRESH_EXPIRES` defaults to seven days.
- `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` enable registration, verification, and attendance mail. Verify the sender in Brevo.
- `CLIENT_ID` and `CLIENT_SECRET` enable Google sign-in. Register `https://<render-service-domain>/auth/google/callback` as an Authorized redirect URI on that Google OAuth client. The backend builds this URI from Render's `RENDER_EXTERNAL_URL`. Set `GOOGLE_CALLBACK_URL` to the full HTTPS callback URL if the service uses a custom backend host. Production rejects callbacks on the frontend host, localhost, and IP literals. Render runtime also enables secure session cookies when `NODE_ENV` is absent.

Render supplies `PORT`. Set `API_BASE_URL` to the HTTPS Render origin in the Vercel Production environment before the frontend build. Set the Google OAuth client's Authorized JavaScript origin to the canonical HTTPS Vercel origin. On Render, the Google callback redirects the browser to the frontend's proxied `/auth/google/complete` route, where the backend verifies the state and sets the session cookies on the frontend host.

Set `TRUSTED_PROXY_CIDRS` only when the incoming reverse proxies and their IP ranges are known. This lets IP-based rate limits use the forwarded client address through that trusted chain.

Check the live backend's `/health`, then sign in through the Vercel deployment and verify each role. Test QR attendance on an HTTPS URL with camera and location permissions. Use designated test records and recipients for any checks that write data or send email.

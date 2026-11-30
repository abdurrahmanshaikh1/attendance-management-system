# Attendance Management System

The Express API and Next.js frontend use MongoDB for academic data and Redis for login sessions and email jobs.

## Run locally

1. Start MongoDB on port 27017 and Redis on port 6379.
2. In `Attendance-System`, copy `.env.example` to `.env` if needed. Set distinct, randomly generated JWT secrets, then run `npm ci` and `npm start`. The API defaults to port 5000.
3. In `Attendance-System-Frontend`, run `npm ci` and `npm run dev`. Open [the local app](http://localhost:3000). Set `API_BASE_URL` in the frontend environment when the API runs at a different URL.

The frontend proxies API requests through the site origin. Set backend `FRONTEND_URL` to the origin users open in their browsers. Use HTTPS for a deployed frontend so browsers permit camera access and accept secure session cookies.

## Demo accounts

Run the seed only against the intended development database. In PowerShell, enter the shared demo password at the prompt. The script creates Manager, Teacher, and Student accounts, and updates the roles and verification flags of existing accounts. It resets a password only if it differs from the supplied demo password.

```powershell
$env:DEMO_ACCOUNT_PASSWORD = Read-Host 'Demo password' -MaskInput
npm run seed:demo
Remove-Item Env:DEMO_ACCOUNT_PASSWORD
```

On Windows PowerShell 5.1, use PowerShell 7 for the masked prompt. Change the shared demo password before using these accounts outside local development.

A Manager creates the semester, classes, courses, enrollments, and timetable. A Teacher opens an attendance session for an assigned lecture. The demo Student can enroll their face under **Profile**, then use the classroom QR code, camera, and location to check in. The Student can view completed lecture history.

## Integrations

- **Brevo** requires `BREVO_API_KEY` and an active verified `BREVO_SENDER_EMAIL`. Registration email and resend jobs run through BullMQ. Redis 6.2 or later is recommended for the email queue.
- **Google OAuth** requires `CLIENT_ID` and `CLIENT_SECRET`. Register `http://localhost:3000/auth/google/callback` for local use and the equivalent URL on the deployed frontend. Google sign-in links verified institutional or Gmail identities to existing verified accounts.
- **Face verification** loads models from the frontend checkout when both repositories are next to each other. A separately deployed backend loads them from `FRONTEND_URL/models`. It compares the submitted image against the enrolled face descriptor. Browser-supplied location and face matching do not provide device attestation or liveness detection.

## Verify

Run `npm test` in the backend with both local services running. It uses a disposable MongoDB database and isolated Redis sessions. It checks seeding, login, refresh, logout, role and resource access, academic setup, attendance history, and server-side face inference. Run `npm run build` in the frontend to check the production build.

## Production hosting

| Service | Repository root | Build command | Start command |
| --- | --- | --- | --- |
| Render Node web service | `Attendance-System` | `npm ci` | `npm start` |
| Vercel Next.js project | `Attendance-System-Frontend` | `npm run build` | Managed by Vercel |

Use Node.js 22 on both platforms. Set the Render health check path to `/health`. The endpoint returns HTTP 200 when MongoDB and Redis are connected and HTTP 503 otherwise.

In Render, set `NODE_VERSION` to 22 and `NODE_ENV` to production, set `FRONTEND_URL` to the canonical HTTPS Vercel origin, and configure these values in the service dashboard.

- `MONGO_URI` points to the intended MongoDB Atlas database. Grant the Atlas database user access to that database and allow the Render service's outbound IP ranges in Atlas.
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, and `REDIS_TLS` use the managed Redis provider's connection settings. The Redis server must support BullMQ commands.
- `JWT_SECRET` and `REFRESH_SECRET` are distinct random secrets. `REFRESH_EXPIRES` defaults to seven days.
- `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` enable registration, verification, and attendance mail. Verify the sender in Brevo.
- `CLIENT_ID` and `CLIENT_SECRET` enable Google sign-in. Register `https://<vercel-production-domain>/auth/google/callback` with Google.

Render supplies `PORT`. Set `API_BASE_URL` to the HTTPS Render origin in the Vercel Production environment before the frontend build. The Next.js rewrites serve API and OAuth requests from the frontend origin, which keeps session cookies on the site users visit and lets the backend enforce the configured origin. Keep the same canonical frontend hostname for browser access, email links, and the Google callback.

Check the live backend's `/health`, then sign in through the Vercel deployment and verify each role. Test QR attendance on an HTTPS URL with camera and location permissions. Use designated test records and recipients for any checks that write data or send email.

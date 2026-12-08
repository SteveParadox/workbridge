# WorkBridge administration

The private dashboard is at /admin. It is not linked in the public navigation or sitemap and is marked noindex. It manages job applications (including CV downloads), employer staffing requests, and contact inquiries. No public signup or default credentials are provided.

## Activate the backend

1. Create a dedicated Supabase project. Run supabase/workbridge.sql in its SQL editor.
2. In Supabase Authentication, disable public signups, create a confirmed administrator user with a unique strong password, and copy that user's UUID. Configure authentication rate limits and secure account recovery. Do not enable mandatory MFA without extending the login flow to support it.
3. Set these **server-side** Vercel production environment variables:
   - SUPABASE_URL (https://<project-ref>.supabase.co)
   - SUPABASE_PUBLISHABLE_KEY (sb_publishable_...)
   - SUPABASE_SECRET_KEY (sb_secret_...; server-only, never publish it)
   - WORKBRIDGE_ADMIN_USER_ID (the single permitted administrator UUID)
   - WORKBRIDGE_SITE_ORIGIN (https://workbridgeconsultingng.com, optional; both official www and non-www HTTPS origins are accepted when either is configured)
4. Redeploy. Visit /admin and sign in. Sessions expire after at most one hour. Preview domains cannot submit by default; use an isolated test database and set the exact preview origin if testing there.
5. Test each public form with synthetic data; confirm it appears in the dashboard, status changes persist, CV downloads require authentication, and unauthorized requests receive 401/403. Test the unconfigured service path too. Run npm ci, npm run typecheck, and npm run build.

## Data handling
The database uses RLS, with no anonymous or ordinary authenticated access. The server alone uses the secret API key (mapped by Supabase to the service_role database role); administrator authorization is verified with Supabase Auth on every protected request. CVs are stored as base64 in the database (2 MB maximum original size), never publicly exposed. They are downloaded as attachments, not rendered. File signatures are checked, but this is not malware scanning. Scan attachments before opening. For higher volume, migrate CVs to private object storage and implement malware scanning.

Submission quotas are 10 per client and 200 globally per hour. Requests without a trusted Vercel client IP share a single quota. Use additional platform-level rate limiting or a bot challenge for high-traffic deployments.

Set a documented retention policy, publish a privacy notice, restrict access, review backup and recovery practices, and periodically purge old submissions and expired quota records via the Supabase SQL editor. No automated retention/deletion job is installed. Rotate credentials if exposed. Until the SQL schema and environment are configured, public submissions fail safely rather than claiming success.

## Dashboard checks
Verify login and logout, 320px mobile display, long unbroken email addresses and messages, empty results and backend failure states. Verify category/status filters, exact counts, 25-record pagination, stale-status conflicts across tabs, and preservation of filters after saving. Verify the public navigation/footer/WhatsApp/analytics are absent in the administration area. Use synthetic data for testing.

## Job publishing
After running workbridge.sql, run supabase/jobs.sql in the same Supabase project's SQL editor (including for an existing installation). No additional service or environment variables are required. Open /admin/jobs, create a draft or publish directly; title, location and description are required for publication. Preview is local and does not publish. Closing or saving a published vacancy as a draft removes it from public listings. Deadlines are inclusive in Africa/Lagos local time. The public page is /jobs; published jobs have stable individual URLs and job-specific applications record a vacancy reference. Test expiry, concurrent edits, closing while a candidate applies, and draft privacy. Existing general applications still work. Never publish confidential employer details or fictitious vacancies. No external job board syndication is provided.
The sitemap includes up to 1,000 currently open vacancy URLs; larger installations should add sitemap pagination. A failed job query retains the static page URLs.

## Job publishing hardening upgrade
Rerun the updated supabase/jobs.sql before deploying this revision. The new RPCs are mandatory for saving vacancies and submitting vacancy-specific applications; the old submission RPC remains available for general applications. Test lost-response retries using the same operation identifier, stale revisions, expiration at midnight WAT, rejected draft/closed applications, and the Applications link on each job. Existing job applications retain their recorded vacancy reference. Older vacancy pages must be refreshed to include the current revision. Request body sizes are bounded in the new jobs endpoint and public submission endpoint.
Run supabase/jobs-regression.sql on a disposable configured database to verify the job lifecycle and authorization grants. It rolls back synthetic fixture writes. The script is not a replacement for browser and concurrent-request integration tests.

## Supabase API key migration
Use the Publishable and secret API keys tab in Supabase Settings > API Keys. New setups need only the modern pair listed above. Older deployments can keep their complete legacy pair (SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY) temporarily, but configure both new variables and redeploy to switch. Any configured modern variable (including an empty one) requires a valid complete modern pair; no fallback occurs. Legacy JWTs must have the expected role and hosted project reference. These are local configuration checks, not signature verification; Supabase authenticates requests. Opaque modern keys cannot be checked for project membership offline. Verify administrator login/logout, listings, publishing, submissions and CV downloads before removing the old environment variables and disabling the legacy keys in Supabase (check other clients first). User access JWTs are still sent as bearer tokens for authenticated Auth requests; opaque API keys are sent only in apikey. No database migration or new administrator account is required for the API key change itself. Rotating the backend key changes the IP quota hash, so existing per-client quota counters will reset for that hour; the global quota remains intact. The legacy fallback is transitional and should be removed after migration. Run npm run test:credentials to test key selection, header isolation and invalid request paths using synthetic values before deployment. See https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys.

## Origin validation and HTTP 403
Both https://workbridgeconsultingng.com and https://www.workbridgeconsultingng.com are allowed when either official production origin is configured. Other production hosts and preview origins are not automatically allowed. Set the exact origin for isolated previews; local development permits exact loopback origins. Do not disable origin validation. Sign in through /admin, not by navigating directly to the POST-only session endpoint. Cookies remain host-only; use one host consistently and configure a single canonical redirect at the hosting layer if desired. Run npm run test:origins before deploying.

### Native form POSTs
Admin responses must use Referrer-Policy: same-origin rather than no-referrer. Browsers can serialize Origin as null on native form POSTs under no-referrer, causing the CSRF check to reject legitimate login, status and logout submissions. Keep rejecting absent, opaque and unapproved Origin values. The server logs only a rejection category, not credentials or request contents. After deployment, load a fresh /admin page before retrying login. Check the browser Network panel for the POST request Origin and status, and Vercel logs for origin-rejection diagnostics.

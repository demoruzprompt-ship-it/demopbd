# Provisioning in the client's accounts

Do this with the client present or screen-sharing. Every secret is typed by the client directly into Cloudflare. Budget about 60 to 90 minutes the first time.

## 0. Accounts (client email)
Google account (Workspace or Gmail), Cloudflare account, GitHub account (or the user's GitHub with the client added as collaborator). Decide the Worker name, e.g. `saps-<schoolcode>`.

## 1. Google Cloud
1. Create a project. Enable **Google Sheets API**.
2. **Service account**: IAM > Service Accounts > create. Create a JSON key. Some organisations block key creation (policy `iam.disableServiceAccountKeyCreation`); if so, the client's IT must allow it for this project. Note `client_email`.
3. **OAuth consent screen**: user type External (or Internal for a Workspace domain), app name, support email. Publish to production if teachers use personal Gmail; testing mode limits to listed testers.
4. **OAuth Client ID** (Web application). Authorized JavaScript origins: `https://<worker-name>.<account>.workers.dev` and later any custom domain. No redirect URI needed. Copy the Client ID.

## 2. Google Sheet
1. In the client's Drive, make a copy of the Sheet template (or a blank Sheet; Setup Sistem creates all tabs). One Sheet per client.
2. Share with the service account email as **Editor**. Optionally verify: `node scripts/test-share.mjs <key.json> <SHEET_ID>` (creates and deletes a temporary tab). A 403 means the domain blocks sharing outside the organisation.
3. Copy `SHEET_ID` from the URL.
4. Share the Sheet with admins only. Teachers do not need Sheet access.

## 3. Repository
Fork or copy `demopbd` into the client's GitHub (or a new private repo). Remove the demo video and any `dummy/` data you do not want to ship. Then:
```bash
node skill/saps-sekolah-deploy/scripts/konfigur-klien.mjs --repo . --name saps-<code> --kv <KV_ID>
```
Never commit `.dev.vars` or key files.

## 4. Cloudflare
1. Create the KV namespace: `npx wrangler kv namespace create saps-cache` (or dashboard Storage > KV). Put the id in `wrangler.jsonc` (the script above does it).
2. Workers & Pages > Create > connect the Git repo. No build command; deploy command `npx wrangler deploy`. Pushing to `main` redeploys.
3. Settings > Variables and Secrets:
   - Variables: `SHEET_ID`, `GOOGLE_SA_EMAIL`, `GOOGLE_CLIENT_ID`, `ADMIN_EMAIL` (the first admin).
   - Secrets: `GOOGLE_SA_PRIVATE_KEY` (the PEM `private_key` from the JSON, literal `\n` is accepted), `SESSION_SECRET` (random, 40 characters or more, e.g. `openssl rand -base64 48`).
   `wrangler.jsonc` has `keep_vars: true`, so redeploys do not wipe dashboard values; do not add a `vars` block there.
4. Optional: custom domain on the Worker, then add it to the OAuth authorized origins. Optional: a Cloudflare Rate Limiting rule on `/api/login`.

## 5. First run
1. `node skill/saps-sekolah-deploy/scripts/semak-deploy.mjs https://<worker-url>`; all checks pass.
2. Open the URL, Sign in with the `ADMIN_EMAIL` account, press **Run Setup Sistem**. Check the 13 tabs. Pressing it again must change nothing.
3. Menu > Pengguna: add a second admin and one teacher. Test the teacher in a private window: five analysis tabs, no Urus menu, `#/urus/pengguna` redirects away.
4. Delete `public/test-signin.html` and `public/test-signin.js` before go-live unless you are still checking Google domain behaviour (a `moe-dl` account), then redeploy.

## 6. Migrating from a demo
There is no data to migrate when the demo used dummy data: the client starts with a clean Sheet. Do not reuse the demo's secrets, Client ID or service account. If real data was entered in a demo Sheet by mistake, transfer Sheet ownership to the client, then rotate the service-account key and share only with the new service account.

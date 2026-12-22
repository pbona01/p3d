# Aplund Vault launch

The Vault uses Supabase accounts and database records only. `/vault/app/admin` is the box administration screen; only a user listed in `public.vault_admins` can use it. The storefront checkout still prepares a WhatsApp order and does not process a payment or store an order. A later read-only API check confirmed `public.vault_boxes` and `vault_totals()` now exist; authenticated flows still need live acceptance testing.

## Before publishing

1. The live project now exposes `public.vault_boxes` and `vault_totals()`. If the full consolidated SQL from the launch handoff was applied successfully, **do not rerun the initial migration**. For a fresh project only, apply these files in order:
   - `supabase/migrations/20261213_vault.sql` (only if it has not already run)
   - `supabase/migrations/20261215_vault_integrity.sql`
   - `supabase/migrations/20261216_vault_admin.sql`

   The second file provides duplicate save protection and accurate totals. The third adds admin inventory, batch QR generation, and an unused-label disable action. Keep a database backup before migration. The complete schema has not yet been tested with authenticated customer and admin accounts in this workspace.

2. In Resend, verify a sending domain you control by adding the DNS records Resend provides, then create a sending API key. In Supabase **Authentication → Emails → SMTP Settings**, enable custom SMTP with:

   | Field | Value |
   | --- | --- |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | Resend API key (enter only in Supabase) |
   | Sender email | `vault@YOUR_VERIFIED_DOMAIN` |
   | Sender name | `Aplund Vault` |

   Replace the sender domain with the one verified in Resend. Send a test confirmation and password-reset email to an inbox you control, and check Resend delivery logs. The public Auth settings currently show email signup enabled and email confirmation required; they do not reveal whether custom SMTP is configured.

3. In **Authentication → URL Configuration**, set Site URL to the final Aplund origin. Add `https://YOUR_LIVE_DOMAIN/vault/app` and `https://YOUR_LIVE_DOMAIN/vault/app?recovery=1` to Redirect URLs. The app now explicitly requests those destinations for confirmation and recovery. Verify both links return to the Vault after opening the emails.

4. Create the actual admin account through `/vault/app`, confirm its email, and then use SQL Editor to grant admin to that exact account:

   ```sql
   insert into public.vault_admins (user_id)
   select id from auth.users where email = 'ADMIN_EMAIL_HERE'
   on conflict do nothing;
   ```

   Replace the placeholder. Confirm the `select` found one user. Admin rights are checked again inside every admin database function.

5. The public Supabase URL and publishable key are built into the Vault client, so the connected app can open on Vercel without project environment variables. To target a different Supabase project, set these browser-safe variables in Vercel and redeploy:

   ```text
   VITE_SUPABASE_URL=https://vufyyfnityeysecbmgfr.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<project publishable key>
   ```

   Never put a secret or service-role key in a `VITE_` variable or in client code.

6. Sign in as admin at `/vault/app`, open **Profile → Open box admin** or visit `/vault/app/admin`, choose a capacity and number of boxes, then generate and print the labels. Each printed QR opens `/vault/app/connect?box=<one-time token>`. Attach each label to one physical box. Unused labels can be reprinted or disabled from the admin inventory. Claimed boxes remain visible in inventory, but their tokens are no longer returned to the browser.

## Required live acceptance check

- With a separate customer account, scan and claim one test box, add a goal and a savings record, reload, and sign out and back in. Check the recorded total and history.
- Try the same box QR with a second account. It must be rejected. Confirm that account cannot see the first account's boxes, goals, or entries.
- Disable a different unused box in admin and confirm its QR cannot be claimed.
- Verify recovery email and password reset.
- Check the signed-in dashboard, add-savings sheet, goals, history, profile, and admin print preview on a narrow phone, tablet, and desktop.

The site records amounts users say they put in a physical box. It cannot detect or verify the cash in the box. The live acceptance check needs real Supabase access and accounts; it has not been completed locally.

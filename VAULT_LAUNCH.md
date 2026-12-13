# Aplund Vault launch setup

The storefront is deployed separately from the Vault database. The connected Vault is enabled when the two browser-safe environment variables below are present at build time. Until then, `/vault/app` remains a local preview.

1. In the Supabase project `vufyyfnityeysecbmgfr`, open SQL Editor and run [`supabase/migrations/20261213_vault.sql`](supabase/migrations/20261213_vault.sql) once. Do this before enabling the connected Vault on Vercel.
2. In Supabase Authentication, enable email/password sign-in and decide whether email confirmation is required. Set Site URL to `https://aplund.vercel.app` and add `https://aplund.vercel.app/**` and `http://localhost:3000/**` to redirect URLs.
3. Sign up for the account that will manage boxes. In the SQL Editor, assign that specific authenticated user as admin with:

   ```sql
   insert into public.vault_admins (user_id)
   select id from auth.users where email = 'YOUR_ADMIN_EMAIL'
   on conflict do nothing;
   ```

   Replace the email with the actual account. Never grant admin based on a user-editable profile field.
4. In the Vercel project for `pbona01/p3d`, add these environment variables for Production (and Preview if desired), then redeploy:

   ```text
   VITE_SUPABASE_URL=https://vufyyfnityeysecbmgfr.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<the project's sb_publishable key>
   ```

   The publishable key is browser-safe only because the database uses Row Level Security. Never put a `sb_secret` or `service_role` key in a `VITE_` variable or in this repository.
5. Sign in at `/vault/app`, then open `/vault/app/admin` with the admin account. Generate a box QR, print and attach it to one physical box. The code in the URL is a one-time claim token. Do not publish unused codes or reuse labels.
6. Test with a separate customer account: scan the QR, claim the box, add a goal and a savings record, reload, sign out and back in, then confirm that a second customer cannot view the box or activity. Test on a phone and desktop before handing out printed labels.

The site records cash the customer says they placed in the physical box. It does not detect physical cash or process deposits. Checkout still sends a prepared WhatsApp order; it is not a payment gateway or stored order system.

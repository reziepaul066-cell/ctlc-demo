# CTLC website demo

The public site and admin panel run as static files. The local demo starts with sample meetings, articles, links, and synthesized Bible readings. The configured demo reads from the CTLC Supabase project. Clearing both config.js values switches to isolated browser storage. Demo dates and recordings are illustrative.

## Run locally

From this directory run `python -m http.server 8765 --bind 127.0.0.1`, then visit http://127.0.0.1:8765/. Add `#admin` to open the demo admin.

## Setup for a fresh Supabase project

1. Create a Supabase **demo** project and run `supabase.sql` in its SQL Editor.
2. Create an email/password account under Authentication, then run `insert into public.admin_users (user_id) values ('YOUR_AUTH_USER_UUID');` in the SQL Editor using the account's actual UUID.
3. Put the project URL and browser-safe publishable or legacy anon key in `config.js`. Keep service-role and secret keys out of source control.
4. Sign in at `#admin` and add content. A new connected project starts empty. Published content appears on the public site and linked recordings appear automatically under their event. The page must be reloaded to fetch edits from another browser.

The demo bucket serves audio by public URL. Content policies hide draft entries, but anyone with a draft audio URL can access the file. Use public sample media only. Removing or replacing an upload attempts to delete the unused file if it belongs to the signed-in uploader. The demo uses browser-side search and is intended for a small catalog.

## GitHub Pages

The root contains static, relative-path assets and hash routes compatible with project Pages URLs. Once publication is authorized, push these files to the target repository, then configure Pages to publish from the root of the chosen branch. There is no automatic deployment workflow.

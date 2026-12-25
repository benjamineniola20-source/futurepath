# ScholarStep hosting

## Target host: Vercel

ScholarStep is a Vite + React single-page application. Vercel can build it as a static frontend; Supabase remains responsible for authentication, database, storage and Edge Functions.

### Vercel project settings

- Git repository: `benjamineniola20-source/futurepath`
- Production branch: `main`
- Framework preset: Vite
- Root directory: `./`
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

The root `vercel.json` contains the SPA rewrite for direct page refreshes and baseline browser security headers. The Vite config already uses a root asset base when the Vercel build environment is present.

### Environment variables

Add the existing Supabase project URL and publishable/anon key as Vercel environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Use the exact values already configured for the ScholarStep project. These are browser-facing public configuration values; never add a Supabase service-role key, database password, ALOC provider secret or other private credential to a `VITE_` variable.

Set the same variables separately for Preview and Production. Preview deployments should use a non-production Supabase project when one is available; do not let test accounts or test content modify production data.

### Connect the repository

1. An eligible project owner/administrator signs in to Vercel and chooses **Add New → Project**.
2. Connect GitHub and import `benjamineniola20-source/futurepath`.
3. Apply the settings above and add the Supabase environment variables.
4. Deploy first as a Preview, test sign-in, student practice, teacher approval and course enrolment, then choose the production branch when ready.

Git integration can create Preview deployments for pull requests and deploy the configured production branch automatically.

### Supabase sign-in redirects

After the first Vercel Preview URL is available, add that exact URL to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs. When a stable production URL is chosen, set it as the Site URL and add it to the redirect allowlist. If Google sign-in is enabled, also add the production and preview callback origins/redirect URI required by the Supabase Google provider configuration. Do not use broad wildcard redirect entries for production.

### Android builds

Vercel hosts the web app only. The existing GitHub Actions Android workflow continues to build the installable APK independently.

### Cloudflare

The unused Cloudflare deployment workflow has been removed from this branch. No Cloudflare resources or DNS records have been deleted.


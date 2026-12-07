# FindFive — VALORANT Team Finder

Player profiles, Party management, and Smart Matching for VALORANT teams. Riot Sign On is not implemented; Rank and KDA are self-reported.

## Requirements

- Node.js supported by Next.js 16
- A Supabase project

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from your Supabase project. Never put a Supabase secret/service-role key in a `NEXT_PUBLIC_` variable or client code.

3. Apply the migrations in `supabase/migrations` to the project's Supabase database using the Supabase SQL Editor or Supabase CLI.

4. In Supabase Authentication, enable Email sign-in. Email confirmation behavior follows the project's Auth settings.

5. Start the app:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000), create an account through Supabase Auth, and sign in. Sign-in opens Party Center.

The database migration enables RLS on every application table. Matching profiles use only Rank, KDA, and playable roles. These values are self-reported and are not fetched from or verified by Riot. Riot account records remain unconnected until an approved Riot Sign On integration is implemented.

## Production Deployment

The app uses Supabase Auth in both development and production. Do not set `NODE_ENV` manually; Next.js sets it for the selected command. A production build needs the Supabase public URL and publishable key at build time.

1. Create a separate Supabase project for staging and apply every migration in timestamp order. Test signup, email confirmation, profile saving, Party invites, and matching there before updating the production database. Migrations are not automatically applied by the Next.js build.
2. In Supabase Auth, enable Email sign-in, set the production Site URL and allowed redirect URLs for your domain, and configure a verified SMTP sender such as Resend. Keep email confirmation enabled for public signup.
3. Import the GitHub repository into Vercel (or another Node.js host supporting Next.js Server Actions, Proxy, and streaming). Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the production environment before building.
4. Set `PARTY_INVITE_ENCRYPTION_KEY` as a server-only variable if you enable the encrypted Game Party Code feature. Use the same 32-byte Base64 key across deployments and back it up securely. Do not add a service-role key to the app; the app uses the publishable key with authenticated users and RLS.
5. Apply all pending migrations to the production Supabase project in timestamp order, then deploy and verify signup, confirmation, sign-in/out, profile save, Party create/join/invitations, FIND TEAM, and Match access using separate test accounts.

Start with a small beta. Rank and KDA are self-reported, Riot Sign On is not implemented, report evidence upload is unavailable, and automated data-retention cleanup is not configured.

## Party Management

The Party Center at `/` supports Team Party Code creation and joining, shareable FindFive links, a five-member roster, friend-name search and invitations, leader transfer, kicking and leaving, and Role Composition. Team Party Code is the FindFive website invite; Game Party Code is the optional in-game VALORANT invite. They are separate codes. Invitations sent by player name are accepted or declined by the invited player.

Party mutations use authenticated database functions and transactions. Row Level Security restricts Party data to active members. The legacy optional Riot-invite storage uses server-side AES-256-GCM encryption; `PARTY_INVITE_ENCRYPTION_KEY` is not required for the current matching MVP. Configure it only if using those optional invite actions:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Keep the same key in a secure server-only environment and back it up: changing or losing it makes already-saved invites unreadable. Never expose it through a `NEXT_PUBLIC_` variable. The database stores ciphertext only, does not expose the invite table through RLS, and deletes invites when a Party closes.

The Party Center refreshes from Supabase Realtime for Party, member, role, activity, and invitation changes, with polling as an inbox fallback. Realtime is a notification layer only; database functions remain responsible for validation and authorization. Apply `20261207160000_party_friend_invitations.sql` after the existing migrations to enable friend search and invitations.

If profile saving returns `PGRST202` for `save_player_matching_profile`, apply `20261207170000_matching_profile_rpc_refresh.sql`. It recreates the RPC with the expected named arguments and notifies PostgREST to refresh its schema cache.

## Matching (Phases 3–4)

Matching is available directly from the Party Center at `/`; `/matching` redirects there. FIND TEAM starts a Solo queue or, for a Party leader, queues the whole Party. The Smart Matching worker scores fresh Rank, self-reported KDA similarity, Role fit, and queue fairness; it preserves Parties and stores a versioned quality snapshot for each Match. KDA is an internal similarity estimate, not Riot MMR. Matching freshness and role-relaxation thresholds come from the active database configuration.

Competitive Compatibility remains separate from Matching Score. Without an active, verified ruleset and a supported evaluator, the result stays `UNKNOWN` or `NEEDS_REVIEW`; the system does not claim `COMPATIBLE` based on a score.

Queueing is available without Riot Sign On. Each queued player must have a current Rank, KDA, and at least one playable role; Party members must all have a complete profile. The global matching worker runs as part of queue creation and can also be invoked by a trusted server-role worker; never expose service-role credentials to the browser. Apply all migrations, including `20261206170000_mvp_matching_without_rso.sql`, before using FIND TEAM.

Queue state and Match changes use Supabase Realtime with API polling as a fallback. Realtime messages contain no Invite values.

The Phase 4 migration adds profile Rank metadata, Skill Snapshots and scores, versioned matching configuration, Competitive rulesets, and member-only Match quality explanations. The MVP migration makes RR optional and uses the existing KDA field for team similarity. Initial scoring weights are starting values for development, not empirically optimized production settings.

## Trust & Safety (Phase 5)

Phase 5 adds Match history and completion records, private Feedback, player Reports and Blocks, moderation cases and decisions, sanctions and appeals, reputation snapshots, notifications, and the `/safety` and `/admin/moderation` pages. Apply the Phase 5 migration only after reviewing and testing it against a separate Supabase database; this repository does not automatically deploy migrations.

The migration deliberately creates no Admin account. After applying it, bootstrap the first Admin from a trusted Supabase SQL Editor session using the UUID of an existing, verified account:

```sql
insert into public.user_trust_roles (user_id, role)
select id, 'ADMIN'
from public.users
where id = '<AUTH_USER_UUID>'::uuid
on conflict (user_id, role) do nothing;
```

Replace the placeholder with the account UUID from Supabase Authentication. Never expose or use a service-role key in the browser. After bootstrap, manage Moderator/Admin roles from the protected moderation dashboard. Permanent suspension is restricted to Admins; an Appeal must be reviewed by someone other than the original sanction issuer.

Report evidence upload is intentionally unavailable until a private Storage bucket, access policies, file limits, and expiry cleanup are configured. The current schema records notification and audit timestamps but does not run automated retention/deletion jobs; define and implement a retention schedule before production use. Reports are not public, an unreviewed Report does not affect reputation or matching, and moderation sanctions apply only within this platform.

## Commands

```bash
npm run dev
npm run lint
npm run build
```

Do not commit `.env.local` or real credentials. The publishable key is intended for browser use only with the included RLS policies; no service-role key is required by this starter.

# Discord membership and deployment isolation

## Discord OAuth login gate

The login request asks for `guilds.members.read`. The server exchanges the Supabase OAuth code, then calls Discord's `GET /users/@me/guilds/{guild.id}/member` with the provider access token. The returned member ID must match the authenticated Discord identity. Every real login is verified; there is no switch to turn the gate off. Unknown members and members with incomplete membership screening are denied. Timeouts, expired tokens, missing scopes, incomplete configuration, or invalid responses deny verification rather than grant access.

### Who may log in

- A member with the Patient role (`1338835105841676322`) is denied **unless** they also hold a SAHD staff role. Example: Patient + Medical Student is permitted; Patient alone, or Patient + a non-staff role such as Booster, is denied.
- A member without the Patient role is permitted.
- A member holding both Medical Service and Fire Department is denied until staff correct their division.

The staff role list lives in two places that must stay in sync: `STAFF_ROLE_IDS` in `lib/discord-membership.ts` (application check) and `register_verified_discord_session` in `supabase/migrations/043_discord_staff_roles.sql` (database check). When a Discord role is added or removed, update both, then run the changed function in the production Supabase SQL Editor.

| Discord role | Role ID | Portal effect |
| --- | --- | --- |
| Medical Service | `1382231790978076776` | Division: Medical Service |
| Fire Department | `1338831133747707974` | Division: Fire Department |
| Director | `1374658172450766908` | Position |
| Deputy Director | `1374659075958112276` | Position |
| Advisor | `1374659182992822292` | Position |
| Chief | `1329347865381699602` | Position |
| Deputy | `1382218155774181508` | Position |
| Doctor - General Practitioner | `1382224822699819048` | Position (Medical Service) |
| Doctor - Resident | `1382224741682778163` | Position (Medical Service) |
| Doctor - Attending | `1338833106983194636` | Position (Medical Service) |
| Medical Student | `1374707078286807060` | Position (Medical Service) |
| First Responder | `1329343996425666592` | Position (Fire Department) |
| Firefighter | `1354732065748287578` | Position (Fire Department) |
| Lieutenant | `1482655729335799929` | Position (Fire Department) |
| Captain | `1382217768283279381` | Position (Fire Department) |
| Trainee | `1329342018048098374` | Login only; Trainee is the default position when no other position applies |
| Admin, Human Resource, Finance, Event Staff, Public Relations, Paramedic | `1329427950201995284`, `1329347443132731422`, `1338833357093474328`, `1563870624911196180`, `1351563773135294474`, `1339080057322471454` | Login only |
| Patient | `1338835105841676322` | Denied without a staff role |

Position roles are synced on every login and are authoritative: a position assigned in the Admin Panel without the matching Discord role is removed at the member's next login. Specialties (Anesthesiology, Psychiatry, Neurosurgery, Traumatology, Forensic Medicine) have no Discord role and are kept. When a member has no division role, the division is inferred from division-specific position roles (for example Medical Student → Medical Service); conflicting medical and fire positions leave the division empty. No Discord role grants portal administrator privileges; `access_role` stays managed in the Admin Panel.

### Environment variables

Set these server-only variables in both local development (`.env.local`) and Vercel:

- `DISCORD_GUILD_ID=1329133647852343356`
- `DISCORD_PATIENT_ROLE_ID=1338835105841676322`
- `DISCORD_VERIFICATION_SECRET`: at least 32 random characters; use the same value across instances of this deployment. Do not expose it using NEXT_PUBLIC.

`DISCORD_VISITOR_ROLE_ID` and `DISCORD_MEMBERSHIP_REQUIRED` are no longer read; remove them if present. Changing an environment variable in Vercel requires a new deployment.

### Login proof

No bot is required. A 7-day HttpOnly, signed cookie records successful login verification, bound to the Supabase user, guild ID, and Patient role ID. Every portal server client checks that proof. The proof contains no Discord token and cannot be reused by another account. Role changes are checked on the next OAuth login; this is not continuous Discord membership monitoring. After 7 days the user must sign in again. Changing the signing secret or `DISCORD_PATIENT_ROLE_ID` invalidates existing proofs.

The database also records each verified session (`verified_discord_sessions`, migration 038), and `is_active_member()` requires one, so direct Supabase API clients without a verified Discord login are refused by RLS. This complements Supabase Auth; it does not replace it.

## Landing page versus portal deployments

Current state: one Next.js application and one Vercel project. A deployment builds a new version before promotion; updating public landing content does not require stopping the active production deployment. An active form can still encounter client/server version changes during promotion. Browser drafts help recover text, and Vercel Skew Protection can keep clients on their original deployment where supported by the account plan.

Two levels of separation are possible:

1. Gallery content without code deployments: store image files and an approved gallery manifest in a public storage bucket or CMS; fetch the manifest with caching and keep the bundled gallery as fallback. Uploading new gallery content then does not deploy either application. The current gallery is still bundled; this is a proposed next change.
2. Fully independent applications: create a public-site Vercel project and a portal Vercel project, with separate build roots/deployment triggers. Keep `dashboard-sahd.vercel.app` as the portal origin and give the public site its own Vercel URL. Use full navigation between origins, keep all authentication callbacks and cookies on the portal, and explicitly update Supabase redirect URLs. One repository is possible, but shared-code changes must trigger both affected builds. Two separately deployed apps are not created merely by adding route groups.

Do not change the current production domain or OAuth callback during the presentation cleanup. Project separation remains a proposal until separate project URLs and routing are chosen.

References: https://docs.discord.com/developers/resources/user#get-current-user-guild-member ; https://vercel.com/docs/skew-protection ; Next.js local guide `node_modules/next/dist/docs/01-app/02-guides/multi-zones.md`.


## Seven-day portal sessions
Apply `019_seven_day_sessions.sql`. Server requests verify the original OAuth authentication timestamp, and restrictive database/storage policies verify the authenticated session creation time. Refreshing an access token does not extend the seven-day window. The browser signs out when that window ends (and rechecks when the tab becomes visible).

Logout revokes the local Supabase session and clears authorization proofs. Every sign-in uses Discord `prompt=consent`, so users explicitly click Authorize and can switch Discord accounts. No silent authorization is requested. A new successful OAuth sign-in starts a new seven-day portal session.

Tutorial replays start at Dashboard and omit character-name onboarding. The welcome prompt is marked complete in the profile after Next or Skip, so it does not reappear on another device.

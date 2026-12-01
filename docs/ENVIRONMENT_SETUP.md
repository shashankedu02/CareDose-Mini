# Environment setup

Goal: a working local machine for CareDose (Mini). Commands marked "after M01" need the project skeleton that Milestone 0 creates.

## 1. Where to keep the project

The documentation folder `D:\Care dose\MINI project` contains spaces, which break some tools (Supabase CLI, Docker volume mounts, shell scripts). Use a path without spaces for the working copy:

- Recommended: inside WSL2, for example `~/caredose-mini`.
- Alternative: `D:\caredose-mini` (no spaces).

Copy the contents of `D:\Care dose\MINI project` there once, then `git init` (or clone your remote). Keep working only in that copy.

## 2. One-time machine setup (Windows)

1. Enable WSL2 and install Ubuntu (`wsl --install` in an administrator PowerShell, then restart).
2. Install Docker Desktop and enable WSL integration for your Ubuntu distribution. Confirm: `docker run hello-world`.
3. In Ubuntu: install Node.js current LTS (for example with `nvm`), Git, and confirm `node -v`, `npm -v`, `git --version`.
4. Install VS Code with the WSL extension; open the project with `code .` from inside WSL.
5. Install Claude Code and sign in; run it from the project root so it reads `CLAUDE.md`.
6. Configure Git identity with your own name and email (so commits show you as author):
   ```
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
7. Create free accounts: Supabase, Cloudflare, GitHub.

## 3. First-time project setup (after M01)

```
npm install
cp .env.example .env.local        # then fill the three VITE_ values from `supabase status`
supabase start                    # first run downloads images; needs Docker running
npm run db:reset                  # applies migrations and supabase/seed.sql
npm run db:types                  # regenerates src/shared/supabase/database.types.ts
npm run dev                       # open the printed URL
```

Local URLs and keys are printed by `supabase status`. The local anon key is safe to put in `.env.local`; never use hosted keys locally by accident.

## 4. Edge Function secrets for local work

Create `supabase/functions/.env` (git-ignored) with `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `SEND_PUSH_SECRET`. Generate a VAPID key pair once (the spike documents the command for the chosen library) and put the public key in `.env.local` as `VITE_VAPID_PUBLIC_KEY`. Serve functions locally with `supabase functions serve --env-file supabase/functions/.env`.

## 5. Testing push on real phones

Push needs HTTPS and a reachable origin. Options: deploy a preview to Cloudflare Pages, or expose the local server with a tunnel (for example Cloudflare Tunnel). Android: open the site in Chrome, install, allow notifications. iPhone (iOS 16.4 or later): open in Safari, Share, Add to Home Screen, open the app from the Home Screen icon, then allow notifications.

## 6. Daily commands (after M01)

| Task | Command |
|---|---|
| Start local database | `supabase start` |
| Run the app | `npm run dev` |
| Reset database to migrations plus seed | `npm run db:reset` |
| All quality checks | `npm run check` then `npm run db:test` |
| Stop local database | `supabase stop` |

## 7. Verify your setup

| Check | Expected |
|---|---|
| `docker ps` after `supabase start` | Several Supabase containers running |
| `supabase status` | API URL and keys shown |
| `npm run dev` | App opens, sign-in screen visible (after M02) |
| `npm run check` | Lint, typecheck and unit tests pass |
| `npm run db:test` | pgTAP tests pass |

Problems: see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

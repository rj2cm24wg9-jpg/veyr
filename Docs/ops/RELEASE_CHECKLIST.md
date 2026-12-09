# Release checklist

Copy this into the release pull request and fill it in. A production deploy with an empty box is not a release.

## Before

- [ ] Commit to release (full hash):
- [ ] CI run on that commit, all jobs green (link):
- [ ] Preview deployment built from that commit (id and URL):
- [ ] Smoke (`web/scripts/smoke.mjs`) and endings (`web/scripts/endings.mjs`) passed on that commit (CI job link):
- [ ] Save compatibility tests passed (`web/server/fixtures.test.mjs`, in `npm test`):
- [ ] Current production deployment id, which becomes the rollback target:
- [ ] Rollback target is still listed as a rollback candidate in Vercel:

## Database

- [ ] No change to `web/server/schema.sql` since the last release, **or**
- [ ] The change is additive, the owner approved applying it to the live realm (link to the approval), and the statements to run are listed here:
- [ ] If applied: time applied, by whom, and the result of `vm_enter` and `vm_heartbeat` for an existing character afterwards:

## Release

- [ ] Owner approved this production deploy (link):
- [ ] New production deployment id:
- [ ] `https://veyrmarch.vercel.app` serves the new build (asset hash seen):

## After

- [ ] Smoke run against production: title, new solo character, enter world, one swing, save, reload:
- [ ] An existing save loads (solo file and, if the realm changed, a realm character):
- [ ] Public matchmaking is still off:
- [ ] `DEVELOPMENT_LOG.md` entry written with the ids above:

## Rollback

Promote the rollback target in Vercel (Deployments, the target, Promote to Production). A database change is not undone by this, which is why only additive changes are allowed. Record the rollback in `DEVELOPMENT_LOG.md`.

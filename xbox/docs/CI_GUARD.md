# Running the Safe Startup guards in CI

**Not applied.** `.github/workflows/xbox.yml` lives on the pipeline branch, and pushing a change to it starts that workflow.
Its owner applies it, in the same change as the three shell fixes: today's shell fails, so the package job would not start.

The step needs `xbox/validate/` (`validate-package.mjs`, `safe-startup.mjs`, `scan-web.mjs`, `installed.json`) from
`claude/affectionate-dirac-55qgkx` on that branch first. It needs no `npm ci`, secrets, or new action.

```diff
diff --git a/.github/workflows/xbox.yml b/.github/workflows/xbox.yml
index ffbb33bd..f7bc9b93 100644
--- a/.github/workflows/xbox.yml
+++ b/.github/workflows/xbox.yml
@@ -31,6 +31,8 @@ jobs:
       - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
         with: { node-version: 22 }
       - run: node --test xbox/test/*.mjs
+      # Safe Startup: the package job does not start while the shell's scripts fail these (xbox/docs/VALIDATION.md)
+      - run: node xbox/validate/validate-package.mjs --source xbox/Veyrmarch
 
   package:
     name: signed x64 package
```

Tried in a scratch copy of `d135b61a`: the workflow's own tests still pass, and the new step fails on today's shell.

`xbox/run.json` there says `preflight`, which makes no package. Check it before pushing: with `package`, a push under
`xbox/` to that branch or `main` builds one. That includes merging `xbox/validate/` once the workflow is on `main`.

# Graphics Batch 4 evidence

The `before/` images are the Batch 1 low-tier headless references copied from
`Docs/graphics/vq/baseline/low-1280x720-headless/` for the creek bridge,
Kingsroad, Mire and Keep views. The after capture harness could not complete in
this managed runner: Chromium closes during the harness' title-screen click
despite the Vite preview being healthy (`ERR_CONNECTION_REFUSED` only occurred
after the preview session ended). Re-run the standard VQ command from
`web/scripts/vq/vq.mjs` against the preview to populate `after/`.

Recorded Batch 1 Low-tier reference counts at 844×390: Mire 167 calls /
231,741 tris; Keep 155 calls / 110,233 tris. The Batch 4 additions are one
batched weather layer (hidden for clear zones) plus shader-only water and post
changes; no external assets were added.

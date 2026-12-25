/** Hover and screen-reader name for the fine-tune disclosure.
 *  The summary shows "Fine-tune" or "Fine-tune (N changed)". Neither says
 *  these are that preset's own graphics settings, and "changed" does not
 *  say they differ from the plain preset. */
export function graphicsDetailSummaryLabel(changed: number, preset: string): string {
  const n = Number.isFinite(changed) ? Math.trunc(changed) : 0;
  if (n <= 0) return `Fine-tune individual graphics settings for the plain ${preset} preset`;
  const differ = n === 1 ? "1 setting differs" : `${n} settings differ`;
  return `Fine-tune (${n} changed): ${differ} from the plain ${preset} preset`;
}

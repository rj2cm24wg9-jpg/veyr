/** How full the controller keyboard's field is, shown beside its name.
 *  HTML leaves maxLength at -1 when the field has no cap; that, and 0, show
 *  nothing, so a limit is never invented. At the cap the next letter is
 *  dropped with no other sign, so the line says full. */
export function oskLimitLabel(length: number, maxLength: number): string {
  if (!Number.isFinite(maxLength) || maxLength <= 0) return "";
  const cap = Math.trunc(maxLength);
  if (cap < 1) return "";
  const used = Number.isFinite(length) ? Math.min(cap, Math.max(0, Math.trunc(length))) : 0;
  return used >= cap ? `${cap} of ${cap}, full` : `${used} of ${cap}`;
}

/** Spoken name for one noticeboard need chip.
 *  The chip draws "name have/n" and the is-got class only, so a reader
 *  cannot tell a shortfall from a full stack. */
export function needChip(name: string, have: number, n: number): { label: string; remaining: number } {
  const remaining = Math.max(0, n - have);
  const label = `${name}: have ${have} of ${n}${have >= n ? ", enough gathered" : `, still need ${remaining} more`}`;
  return { label, remaining };
}

/**
 * Words for the Online panel's realm line. The same string is shown as text
 * and set as the aria-label, so connection and the live count are not carried
 * by colour, an icon, or by leaving the line out.
 *
 * A reached world with nobody in it is an offline line. `null` means the realm
 * was not reached. `unset` is a build with no online realm.
 */
export function onlineStatusLabel(online: number | null, unset = false): string {
  if (unset) return "Offline — online worlds are not set up";
  if (online == null || !Number.isFinite(online)) return "Offline — realm not answering";
  const n = Math.max(0, Math.trunc(online));
  if (n === 0) return "Offline — nobody in realm";
  return `Online — ${n} ${n === 1 ? "player" : "players"} in realm`;
}

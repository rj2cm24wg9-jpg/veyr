/** One spoken phrase for the open talk line: who is on the nameplate, then the full line.
 *  The talk box already labels the speaker and the line separately, so this
 *  string is live-region text only and must not also be an aria-label. */
export function capTalkLabel(talk: { name: string; role: string; text: string } | null | undefined): string {
  if (!talk) return "";
  const who = [talk.name.trim(), talk.role.trim()].filter(Boolean).join(", ");
  return [who, talk.text.trim()].filter(Boolean).join(". ");
}

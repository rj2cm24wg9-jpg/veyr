/** Hover name for the open talk line. The line is already shown; this names the speaker, and the role when there is one. */
export function capTalkTitle(talk: { name: string; role: string } | null | undefined): string {
  if (!talk) return "";
  return [talk.name.trim(), talk.role.trim()].filter(Boolean).join(", ");
}

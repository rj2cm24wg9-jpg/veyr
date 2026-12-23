/** True when a realm call failed because the database has no such function: PostgREST's PGRST202, or Postgres's own 42883. */
export function lacksFunction(e: unknown): boolean {
  const code = (e as { code?: unknown } | null | undefined)?.code;
  return code === "PGRST202" || code === "42883";
}

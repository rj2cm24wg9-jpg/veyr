export function acquireRef<T>(users: Map<T, number>, value: T) {
  users.set(value, (users.get(value) ?? 0) + 1);
}

export function releaseRef<T>(users: Map<T, number>, value: T) {
  const count = users.get(value);
  if (count !== undefined) users.set(value, Math.max(0, count - 1));
}

export function zeroAfterUse<T>(users: ReadonlyMap<T, number>, value: T) {
  return users.has(value) && users.get(value) === 0;
}

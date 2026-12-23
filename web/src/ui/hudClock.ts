/** The world clock under the minimap, e.g. "Day 3 – 17:42" (the day is the shared world's; a solo game shows the time alone). */
export function clockLabel(hour: number, day?: number) {
  const safeHour = Number.isFinite(hour) ? hour : 0;
  const minutes = Math.floor((((safeHour % 24) + 24) % 24) * 60);
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const wholeDay = day !== undefined && Number.isFinite(day) ? Math.floor(day) : 0;
  return wholeDay > 0 ? `Day ${wholeDay} – ${time}` : time;
}

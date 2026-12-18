/** The world clock under the minimap, e.g. "Day 3 – 17:42" (the day is the shared world's; a solo game shows the time alone). */
export function clockLabel(hour: number, day?: number) {
  const minutes = Math.floor((((hour % 24) + 24) % 24) * 60);
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return day && day > 0 ? `Day ${day} – ${time}` : time;
}

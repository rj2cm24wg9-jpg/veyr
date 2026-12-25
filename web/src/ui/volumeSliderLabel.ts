/** Hover title and spoken value for one settings volume slider.
 * The row shows only the channel. This names that channel and the
 * percent the slider is on, for the tooltip and aria-valuetext. */
export function volumeSliderLabel(channel: string, percent: number): string {
  return `${channel} volume, ${Math.round(percent)}%`;
}

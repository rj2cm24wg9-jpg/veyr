/** Hover and screen-reader name for one fine-tune choice. The button shows only the value. */
export function graphicsDetailTitle(setting: string, value: string): string {
  return `${setting}: ${value}`;
}

/** Hover and screen-reader name for dropping fine-tuning. The button says "Back to plain {preset}". */
export function graphicsDetailPlainTitle(preset: string): string {
  return `Restores the plain ${preset} quality preset`;
}

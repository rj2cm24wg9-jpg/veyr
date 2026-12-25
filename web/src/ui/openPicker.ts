/**
 * Opens a file input's picker and says whether the browser allowed it. A controller press is not always a user
 * gesture, and `click()` then does nothing at all; `showPicker()` throws instead, so the player can be told.
 */
export function openPicker(input: (Pick<HTMLInputElement, "click"> & { showPicker?: () => void }) | null, activation: { isActive: boolean } | undefined = globalThis.navigator?.userActivation): boolean {
  if (!input) return false;
  try {
    if (input.showPicker) input.showPicker();
    else if (activation && !activation.isActive) return false;
    else input.click();
    return true;
  } catch {
    return false;
  }
}

export const pickerRefused = (xbox: boolean) =>
  xbox ? "Edge did not open its file picker for the controller. Hold Menu for Edge's pointer, then click Load from file." : "The browser did not open its file picker. Click or tap Load from file again.";

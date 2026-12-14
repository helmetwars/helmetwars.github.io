/** Captures the mouse without the computer's pointer acceleration, where the browser allows it. */
export function lockMouse(target: HTMLElement): void {
  const plain = () => Promise.resolve(target.requestPointerLock()).catch(() => {});
  // The lib types do not list the option yet.
  const raw = target.requestPointerLock as (options?: { unadjustedMovement: boolean }) => Promise<void> | void;
  try {
    Promise.resolve(raw.call(target, { unadjustedMovement: true })).catch((error: DOMException) => {
      if (error?.name === 'NotSupportedError') void plain();
    });
  } catch {
    void plain();
  }
}

/**
 * In fullscreen, hands Escape and the browser's shortcuts to the game, so Escape opens the pause menu
 * and Ctrl+W is less likely to close the tab. Chrome only; holding Escape still leaves fullscreen.
 */
export function lockKeysInFullscreen(): () => void {
  const keyboard = (navigator as Navigator & { keyboard?: { lock?(): Promise<void>; unlock?(): void } }).keyboard;
  if (!keyboard?.lock) return () => {};
  const change = () => {
    if (document.fullscreenElement) keyboard.lock!().catch(() => {});
    else keyboard.unlock?.();
  };
  document.addEventListener('fullscreenchange', change);
  change();
  return () => document.removeEventListener('fullscreenchange', change);
}

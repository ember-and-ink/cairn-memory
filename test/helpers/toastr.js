import { afterEach, beforeEach, vi } from "vitest";
import { resetToasts } from "../../src/util/log.js";

/**
 * Stub ST's `toastr` for every test in the file (or `describe`) that calls this, and quiet
 * the console Cairn warns into. Each test starts with no toast shown, so a once-per-session
 * toast is seen again.
 *
 * @returns {{warning: import('vitest').Mock, error: import('vitest').Mock}} The current test's mocks.
 */
export function stubToastr() {
  const toastr = { warning: null, error: null };
  beforeEach(() => {
    toastr.warning = vi.fn();
    toastr.error = vi.fn();
    vi.stubGlobal("toastr", { warning: toastr.warning, error: toastr.error });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    resetToasts();
  });
  afterEach(() => {
    resetToasts();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  return toastr;
}

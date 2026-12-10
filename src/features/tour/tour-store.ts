// Whether the tour should open: "pending" until it's skipped or finished,
// kept per company in this browser.
import { companyId } from "@/lib/brain";
import { tourEvent, tourKey, type TourState } from "./tour-model";

export function readTourState(): TourState | null {
  try {
    return localStorage.getItem(tourKey(companyId)) as TourState | null;
  } catch {
    return null;
  }
}
export function writeTourState(state: TourState) {
  try {
    localStorage.setItem(tourKey(companyId), state);
  } catch {
    // Without storage the tour can't remember; it just won't reopen itself.
  }
}

/** Show the tour the next time Work Maps opens (or now, if it's open). */
export function startTour() {
  writeTourState("pending");
  window.dispatchEvent(new Event(tourEvent));
}

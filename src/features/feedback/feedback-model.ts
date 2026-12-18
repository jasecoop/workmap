// Beta feedback: where it's sent, the name we remember, and the thank-you.

/** Workmap Cloud's feedback endpoint. It emails the message to the founder. */
export const feedbackUrl =
  import.meta.env?.VITE_FEEDBACK_URL ?? "https://staging.mapyour.work/api/feedback";

const nameKey = "workmap.feedback.name";

/** The first name someone gave last time, on this device. */
export function rememberedName(storage: Pick<Storage, "getItem"> | undefined) {
  try {
    return storage?.getItem(nameKey) ?? "";
  } catch {
    return "";
  }
}

export function rememberName(
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined,
  name: string,
) {
  try {
    const value = name.trim();
    if (value) storage?.setItem(nameKey, value);
    else storage?.removeItem(nameKey);
  } catch {
    // Private windows can refuse storage; the name just isn't remembered.
  }
}

export function thanksLine(name: string) {
  const first = name.trim();
  return first
    ? `Thanks ${first}, your feedback is on its way to me.`
    : "Thanks, your feedback is on its way to me.";
}

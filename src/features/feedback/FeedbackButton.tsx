import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { XIcon } from "lucide-react";
import {
  feedbackUrl,
  rememberName,
  rememberedName,
  thanksLine,
} from "./feedback-model";
import "./feedback.css";

const storage = typeof window === "undefined" ? undefined : window.localStorage;

type State =
  | { step: "writing"; error?: string }
  | { step: "sending" }
  | { step: "sent"; name: string };

// The "Please feedback" pill, fixed bottom right, and its dialog. The message
// is emailed to the founder through Workmap Cloud.
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(() => rememberedName(storage));
  const [message, setMessage] = useState("");
  const [state, setState] = useState<State>({ step: "writing" });

  function change(next: boolean) {
    setOpen(next);
    if (!next && state.step === "sent") {
      setMessage("");
      setState({ step: "writing" });
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) {
      setState({ step: "writing", error: "Write a message first." });
      return;
    }
    rememberName(storage, name);
    setState({ step: "sending" });
    try {
      const res = await fetch(feedbackUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          message: message.trim(),
          page: window.location.hash || window.location.pathname,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "We couldn't send your feedback.");
      }
      setState({ step: "sent", name });
    } catch (error) {
      setState({
        step: "writing",
        error:
          error instanceof TypeError
            ? "We couldn't reach Workmap. Check your connection and try again."
            : (error as Error).message,
      });
    }
  }

  const sending = state.step === "sending";

  return (
    <>
      <button
        type="button"
        className="feedback-pill"
        onClick={() => setOpen(true)}
      >
        Please feedback 🙏
      </button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent className="feedback-dialog">
          <DialogClose
            className="feedback-close"
            aria-label="Close"
            render={<button type="button" />}
          >
            <XIcon className="size-4" />
          </DialogClose>
          {state.step === "sent" ? (
            <div className="feedback-sent">
              <DialogTitle className="feedback-thanks">
                {thanksLine(state.name)}
              </DialogTitle>
              <p className="feedback-sign">- Jase</p>
              <div className="feedback-actions">
                <DialogClose render={<Button type="button" />}>
                  Close
                </DialogClose>
              </div>
            </div>
          ) : (
            <form className="feedback-form" onSubmit={send}>
              <div className="feedback-intro">
                <DialogTitle>Share feedback</DialogTitle>
                <DialogDescription render={<div />}>
                  <p>
                    Thank you for beta testing and helping smooth out the
                    kinks! I hope Workmap is useful in your work.
                  </p>
                  <p>
                    Please could you provide some feedback - big or small, bug
                    or feature, interface or strategy - it all helps!
                  </p>
                </DialogDescription>
              </div>
              <label className="feedback-field">
                <span className="feedback-label">
                  First name <span>(optional)</span>
                </span>
                <Input
                  value={name}
                  maxLength={80}
                  autoComplete="given-name"
                  onChange={(e) => setName(e.target.value)}
                />
                <span className="feedback-hint">
                  Remembered on this device for next time.
                </span>
              </label>
              <label className="feedback-field">
                <span className="feedback-label">Message</span>
                <textarea
                  className="feedback-message"
                  value={message}
                  maxLength={5000}
                  rows={5}
                  autoFocus
                  placeholder="What's working, what isn't, what you wish it did…"
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              {state.step === "writing" && state.error && (
                <p className="feedback-error" role="alert">
                  {state.error}
                </p>
              )}
              <div className="feedback-actions">
                <DialogClose
                  render={<Button type="button" variant="outline" />}
                >
                  Cancel
                </DialogClose>
                <Button type="submit" disabled={sending}>
                  {sending ? "Sending…" : "Send feedback"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

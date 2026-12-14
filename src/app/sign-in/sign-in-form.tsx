"use client";

import { ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Feedback } from "@/components/ui";
import { errorText } from "@/components/use-action";
import { authClient } from "@/lib/auth-client";

export function SignInForm({ allowPreview, destination }: { allowPreview: boolean; destination: string }) {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setPending(true);
    setSent(false);
    setError("");
    setLink("");
    try {
      const result = await authClient.signIn.magicLink({
        email, callbackURL: destination, errorCallbackURL: "/sign-in?error=1",
      });
      if (result.error) throw new Error(result.error.message || "Use an email on the family list.");
      if (allowPreview) {
        const preview = await fetch(`/api/dev/sign-in-link?email=${encodeURIComponent(email)}`);
        if (preview.ok) setLink((await preview.json()).url || "");
      }
      setSent(true);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={signIn}>
      <label className="field">
        Email address
        <input type="email" name="email" required autoComplete="email" readOnly={pending}
          aria-describedby="sign-in-hint" onChange={() => { setError(""); setLink(""); setSent(false); }} />
      </label>
      <Button pending={pending} type="submit">
        {pending ? "Sending…" : sent ? "Send another link" : "Send sign-in link"}
        {!pending && <ArrowRight aria-hidden="true" />}
      </Button>
      <p className="hint" id="sign-in-hint">No password needed. Your link expires in 15 minutes.</p>
      <Feedback error={error} message={sent ? link ? "Your local sign-in link is ready." : "Check your inbox for a sign-in link." : ""} />
      {link && <a className="button secondary" href={link}>Open the sign-in link <ArrowRight aria-hidden="true" /></a>}
    </form>
  );
}

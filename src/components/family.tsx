"use client";

import { Pencil, Trash2, UserPlus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { ROLES } from "@/lib/types";
import { Dialog } from "./dialog";
import { Field } from "./field";
import { Button, Feedback } from "./ui";
import { request, useAction } from "./use-action";

type Member = { email: string; name: string; role: string };

export function MemberForm({ member, emails }: { member?: Member; emails?: string[] }) {
  const action = useAction();
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const id = useId();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email")).trim().toLowerCase();
    const name = String(data.get("name")).trim();
    const invalid = {
      name: !name ? "Enter their name." : undefined,
      email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? "Enter an email address such as sam@example.com."
        : emails?.includes(email) ? "This address already has access. Choose Edit next to their name." : undefined,
    };
    setErrors(invalid);
    if (invalid.name || invalid.email) {
      requestAnimationFrame(() => form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    action.run(async () => {
      await request("/api/app/allowlist", { name, email, role: data.get("role") });
      if (!member) form.reset();
      form.closest("dialog")?.close();
    }, member ? `Updated ${name}’s details.` : `${name} can now request a sign-in link.`);
  }

  return (
    <Dialog trigger={member ? <><Pencil aria-hidden="true" />Edit</> : <><UserPlus aria-hidden="true" />Add family member</>}
      className={member ? "text-link" : "button"} label={member ? `Edit ${member.name}` : undefined}
      title={member ? `Edit ${member.name}` : "Add family member"}>
      <form noValidate onSubmit={save} className="stack"
        onChange={() => { action.clear(); setErrors({}); }}>
        <p className="hint">{member
          ? "Changes apply to this email address. To use another address, add it separately and remove the old one."
          : "They’ll be able to sign in with this address. No invitation email is sent."}</p>
        <Field name="name" id={`${id}-name`} label="Name" autoComplete="off" error={errors.name}
          defaultValue={member?.name} required readOnly={action.pending} />
        <Field name="email" id={`${id}-email`} label="Email address" type="email" autoComplete="off"
          readOnly={!!member || action.pending} defaultValue={member?.email} error={errors.email} required />
        <label className="field">Role
          <select name="role" defaultValue={member?.role ?? "adult"} disabled={action.pending}>
            {ROLES.map(role => <option value={role} key={role}>{role[0].toUpperCase() + role.slice(1)}</option>)}
          </select>
        </label>
        <RoleGuide />
        <div>
          <Button type="submit" pending={action.pending}>
            {action.pending ? "Saving…" : member ? "Save changes" : "Allow sign-in"}
          </Button>
          <Feedback error={action.error} />
        </div>
      </form>
    </Dialog>
  );
}

export function RoleGuide() {
  return (
    <dl className="role-guide">
      <div><dt>Child</dt><dd>View the menu and library, and rate recipes.</dd></div>
      <div><dt>Adult</dt><dd>Also manage recipes, shopping and Edward’s options, start drafts and suggest changes.</dd></div>
      <div><dt>Owner</dt><dd>All adult actions, plus approving weeks, resolving changes and managing access.</dd></div>
    </dl>
  );
}

export function RemoveMember({ name, email }: Pick<Member, "email" | "name">) {
  const action = useAction();
  return (
    <Dialog trigger={<><Trash2 aria-hidden="true" />Remove</>} className="text-link destructive"
      title={`Remove ${name}’s access?`} label={`Remove ${name}`}>
      <p className="prose">{email} will be signed out and won’t be able to sign in again unless you add this address back.</p>
      <div className="row section">
        <Button className="secondary" disabled={action.pending}
          onClick={event => event.currentTarget.closest("dialog")?.close()}>Cancel</Button>
        <Button className="danger" pending={action.pending} onClick={event => {
          const dialog = event.currentTarget.closest("dialog");
          action.run(async () => {
            await request(`/api/app/allowlist?email=${encodeURIComponent(email)}`, undefined, "DELETE");
            dialog?.close();
          }, `Removed ${name}’s access.`);
        }}>
          {action.pending ? "Removing…" : "Remove access"}
        </Button>
      </div>
      <Feedback error={action.error} />
    </Dialog>
  );
}

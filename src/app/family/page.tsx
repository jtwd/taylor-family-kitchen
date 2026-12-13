import { redirect } from "next/navigation";
import { AllowlistForm, RemovePerson } from "@/components/widgets";
import { listAllowlist, pageActor } from "@/lib/service";

const ROLE_LABEL = { owner: "Owner", adult: "Adult", child: "Child" };

export default async function FamilyPage() {
  const actor = await pageActor();
  if (actor.role !== "owner") redirect("/");
  const people = await listAllowlist();
  return (
    <main>
      <h1 className="display" style={{ fontSize: "2.4rem" }}>
        Family
      </h1>
      <p className="muted">Only these emails can sign in. There are no passwords.</p>
      {people.map((person) => (
        <article key={person.email} className="card">
          <strong>{person.name}</strong>
          <p className="muted" style={{ margin: "4px 0" }}>
            {person.email} · {ROLE_LABEL[person.role as keyof typeof ROLE_LABEL] ?? person.role}
            {person.joined ? "" : " · hasn't signed in yet"}
          </p>
          <RemovePerson email={person.email} />
        </article>
      ))}
      <h2>Invite someone</h2>
      <AllowlistForm />
    </main>
  );
}

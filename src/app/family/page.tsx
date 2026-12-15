import { redirect } from "next/navigation";
import { ActionGroup } from "@/components/action-group";
import { MemberForm, RemoveMember, RoleGuide } from "@/components/family";
import { GoalsEditor, type GoalEditor } from "@/components/goals-form";
import { PageHeading } from "@/components/ui";
import { can } from "@/lib/access";
import { blankGoal, recommendedFor } from "@/lib/goals";
import { listAllowlist, listFamily, listNutritionGoals, pageActor } from "@/lib/service";

export const metadata = { title: "Family access" };

export default async function FamilyPage() {
  const actor = await pageActor();
  if (!can(actor.role, "manageAllowlist")) redirect("/");
  const people = await listAllowlist();
  const members = await listFamily();
  const stored = await listNutritionGoals();
  const editors: GoalEditor[] = members.map((member) => {
    const saved = stored.find((goal) => goal.userId === member.id);
    const goal = saved ?? recommendedFor(member.name) ?? blankGoal();
    return { ...goal, userId: member.id, name: member.name, unsaved: !saved };
  });
  return (
    <div className="management">
      <PageHeading title={<>Family <em>access</em></>}
        description="Only these email addresses can request a sign-in link." />
      <div className="family-layout">
        <section>
          <h2 className="sr-only">Family members</h2>
          <ActionGroup>
            <MemberForm emails={people.map(person => person.email)} />
            <ul role="list" className="people">
              {people.map(({ email, name, role, joined }) => (
                <li className="member" key={email}>
                  <span className="initial" data-initial={name.slice(0, 1).toUpperCase()} aria-hidden="true" />
                  <div>
                    <h3>{name}</h3>
                    <p className="muted">{email}</p>
                    <p className="fine"><strong>{role[0].toUpperCase() + role.slice(1)}</strong>
                      {!joined && " · Hasn’t signed in yet"}</p>
                  </div>
                  <div className="row">
                    <MemberForm member={{ name, email, role }} />
                    <RemoveMember email={email} name={name} />
                  </div>
                </li>
              ))}
            </ul>
          </ActionGroup>
        </section>
        <aside className="roles flow" aria-labelledby="roles-title">
          <h2 id="roles-title">Family roles</h2>
          <RoleGuide />
        </aside>
      </div>
      <section className="goals" id="goals" aria-labelledby="goals-title">
        <h2 id="goals-title">Daily nutrition goals</h2>
        <p className="hint">These are the daily figures each person’s meals are compared with. Saving changes the numbers. At least, up to and about stay as they were recommended.</p>
        <GoalsEditor people={editors} />
      </section>
    </div>
  );
}

import type { Role } from "@/lib/types";

export type Action =
  | "view"
  | "rate"
  | "addRecipe"
  | "editRecipe"
  | "decideRecipe"
  | "deleteRecipe"
  | "suggestPlan"
  | "resolveSuggestion"
  | "approvePlan"
  | "reopenPlan"
  | "createPlan"
  | "decideTweak"
  | "tickGrocery"
  | "manageAllowlist"
  | "manageGoals";

const ADULT: Action[] = [
  "view",
  "rate",
  "addRecipe",
  "editRecipe",
  "decideRecipe",
  "suggestPlan",
  "createPlan",
  "decideTweak",
  "tickGrocery",
];

const OWNER_ONLY: Action[] = [
  "deleteRecipe",
  "resolveSuggestion",
  "approvePlan",
  "reopenPlan",
  "manageAllowlist",
  "manageGoals",
];

export function can(role: Role, action: Action): boolean {
  if (action === "view" || action === "rate") return true;
  if (role === "owner") return true;
  if (role === "adult") return ADULT.includes(action) && !OWNER_ONLY.includes(action);
  return false;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Actor =
  | { kind: "user"; id: string; role: Role; name: string }
  | { kind: "chef" };

const CHEF_ACTIONS = new Set<Action>([
  "view",
  "addRecipe",
  "editRecipe",
  "createPlan",
]);

export function assertCan(actor: Actor, action: Action) {
  if (actor.kind === "chef") {
    if (!CHEF_ACTIONS.has(action)) {
      throw new HttpError(403, "Chef can't do that.");
    }
    return;
  }
  if (!can(actor.role, action)) {
    throw new HttpError(403, "You can't do that.");
  }
}

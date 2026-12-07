"use client";

import { useActionState } from "react";
import type { GoalActionState } from "@/domain/goal";

export function DeleteGoalButton({ action, goalName }: {
  action: (state: GoalActionState) => Promise<GoalActionState>;
  goalName: string;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  return (
    <form action={formAction} onSubmit={(event) => {
      if (!window.confirm(`Delete ${goalName}? It will be removed from the student’s goals. Previously recorded observations will be kept in progress and reports.`)) event.preventDefault();
    }}>
      <button type="submit" className="danger-action" disabled={pending}>
        {pending ? "Deleting…" : "Delete goal"}
      </button>
      {state.status === "error" ? <p role="alert">{state.message}</p> : null}
    </form>
  );
}

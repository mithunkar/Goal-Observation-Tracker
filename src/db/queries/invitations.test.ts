import { drizzle } from "drizzle-orm/node-postgres";
import { describe, expect, it } from "vitest";

import { AuthorizationError, type AuthorizationActor } from "@/auth/authorization";
import { buildDeactivateClassroomAssistantQuery } from "@/db/queries/invitations";
import { SYNTHETIC_SEED_IDS } from "@/db/seed-data";

const database = drizzle.mock();

const teacher: AuthorizationActor = {
  id: SYNTHETIC_SEED_IDS.teacher,
  workspaceId: SYNTHETIC_SEED_IDS.workspace,
  role: "TEACHER",
  status: "ACTIVE",
};

describe("classroom staff queries", () => {
  it("lets a teacher deactivate only an active assistant in their classroom", () => {
    const now = new Date("2026-10-22T12:00:00.000Z");
    const query = buildDeactivateClassroomAssistantQuery(
      database,
      teacher,
      SYNTHETIC_SEED_IDS.assignedAssistant,
      now,
    ).toSQL();

    expect(query.sql).toContain('update "classroom_memberships"');
    expect(query.sql).toContain('"workspace_id"');
    expect(query.sql).toContain('"user_id"');
    expect(query.sql).toContain('"role"');
    expect(query.sql).toContain('"status"');
    expect(query.params).toContain("INACTIVE");
    expect(query.params).toContain(now.toISOString());
    expect(query.params).toContain(SYNTHETIC_SEED_IDS.workspace);
    expect(query.params).toContain(SYNTHETIC_SEED_IDS.assignedAssistant);
    expect(query.params).toContain("ASSISTANT");
    expect(query.params).toContain("ACTIVE");
  });

  it("does not let an assistant remove classroom staff", () => {
    expect(() =>
      buildDeactivateClassroomAssistantQuery(
        database,
        { ...teacher, role: "ASSISTANT" },
        SYNTHETIC_SEED_IDS.assignedAssistant,
      ),
    ).toThrow(AuthorizationError);
  });

  it("does not let an inactive teacher remove classroom staff", () => {
    expect(() =>
      buildDeactivateClassroomAssistantQuery(
        database,
        { ...teacher, status: "INACTIVE" },
        SYNTHETIC_SEED_IDS.assignedAssistant,
      ),
    ).toThrow(AuthorizationError);
  });
});

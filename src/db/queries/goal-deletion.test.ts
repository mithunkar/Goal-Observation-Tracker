import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthorizationActor } from "@/auth/authorization";
import { deleteGoal, listStudentGoals, updateGoal } from "./goals";
import { buildAuthorizedScoringContextQuery } from "./scoring-context";
import { findAuthorizedGoal } from "./strategies";

const actor: AuthorizationActor = {
  id: "10000000-0000-4000-8000-000000000001",
  workspaceId: "20000000-0000-4000-8000-000000000001",
  role: "TEACHER", status: "ACTIVE",
};
const student = { id: "30000000-0000-4000-8000-000000000001", workspaceId: actor.workspaceId, status: "ACTIVE" as const };
const goalId = "40000000-0000-4000-8000-000000000001";
let client: PGlite;
let database: NodePgDatabase;

beforeAll(async () => {
  client = new PGlite();
  // Run the production table definitions and goal deletion migration in PostgreSQL.
  for (const folder of ["20260924063019_core-schema", "20260925021345_young_magneto", "20260926030626_minor_vindicator"]) {
    const sql = await readFile(`drizzle/${folder}/migration.sql`, "utf8");
    await client.exec(sql.split("--> statement-breakpoint").filter((s) => /^\s*CREATE (TYPE|TABLE)/.test(s)).join(";\n"));
  }
  await client.exec(await readFile("drizzle/20261207024817_puzzling_weapon_omega/migration.sql", "utf8"));
  database = drizzle({ client }) as unknown as NodePgDatabase;
}, 20000);
afterAll(async () => { await client?.close(); });
beforeEach(async () => {
  await client.exec("delete from observations; delete from goals; delete from students;");
  await client.query(`insert into students (id,workspace_id,display_name) values ($1,$2,'Student')`, [student.id, actor.workspaceId]);
  await client.query(`insert into goals (id,workspace_id,student_id,title,objective_text,domain,expected_frequency,status,active_from) values ($1,$2,$3,'Focus','Follow a direction','Focus','Each session','ACTIVE','2026-01-01')`, [goalId, actor.workspaceId, student.id]);
  await client.query(`insert into observations (workspace_id,student_id,session_id,goal_id,goal_version,score) values ($1,$2,$3,$3,1,3)`, [actor.workspaceId, student.id, goalId]);
});

describe("goal deletion", () => {
  it("removes a goal from the plan, scoring, and strategy editing while retaining observations", async () => {
    expect(await listStudentGoals(database, actor, student)).toHaveLength(1);
    expect(await deleteGoal(database, actor, student, goalId)).toEqual({ id: goalId });
    expect(await listStudentGoals(database, actor, student)).toHaveLength(0);
    expect(await buildAuthorizedScoringContextQuery(database, actor, student.id)).toHaveLength(0);
    expect(await findAuthorizedGoal(database, actor, student, goalId)).toBeNull();
    expect((await client.query("select * from observations")).rows).toHaveLength(1);
    expect(await updateGoal(database, actor, student, goalId, { title: "Focus", domain: "Focus", objectiveText: "Changed objective", targetScore: null, status: "ACTIVE" })).toBeNull();
    expect(await deleteGoal(database, actor, student, goalId)).toBeNull();
  });
  it("prevents deletion outside the authorized student and workspace", async () => {
    const other = "30000000-0000-4000-8000-000000000002";
    expect(await deleteGoal(database, actor, { ...student, id: other }, goalId)).toBeNull();
    await expect(deleteGoal(database, { ...actor, workspaceId: other }, student, goalId)).rejects.toThrow("not authorized");
    expect(await listStudentGoals(database, actor, student)).toHaveLength(1);
  });
  it("rejects inactive staff", async () => {
    await expect(deleteGoal(database, { ...actor, status: "INACTIVE" }, student, goalId)).rejects.toThrow("not authorized");
    expect(await listStudentGoals(database, actor, student)).toHaveLength(1);
  });
});

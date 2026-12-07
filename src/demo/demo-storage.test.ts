import { describe, expect, it } from "vitest";

import {
  appendDemoSubmission,
  createDemoSubmission,
  createEmptyDemoDrafts,
  restoreDemoDrafts,
  restoreObservationDate,
  restoreDemoSubmissions,
  serializeDemoDrafts,
} from "@/demo/demo-storage";
import { DEMO_SESSION } from "@/demo/fixtures";

const goalIds = DEMO_SESSION.goals.map((goal) => goal.id);

const createCompleteDrafts = () => {
  const drafts = createEmptyDemoDrafts(goalIds);
  drafts[goalIds[0]] = {
    score: "ND",
    noDataReason: "NO_OPPORTUNITY",
    fidelityStatus: "NOT_APPLICABLE",
    note: "",
  };
  drafts[goalIds[1]] = {
    score: 3,
    noDataReason: null,
    fidelityStatus: "PARTIAL",
    note: "",
  };
  drafts[goalIds[2]] = {
    score: 0,
    noDataReason: null,
    fidelityStatus: null,
    note: "",
  };
  return drafts;
};

describe("synthetic demo storage", () => {
  it("round-trips valid drafts for known goals", () => {
    const drafts = createEmptyDemoDrafts(goalIds);
    drafts[goalIds[0]] = {
      score: 0,
      noDataReason: null,
      fidelityStatus: "FULL",
      note: "Fictional context note",
    };

    expect(restoreDemoDrafts(serializeDemoDrafts(drafts), goalIds)).toEqual(
      drafts,
    );
  });

  it("replaces malformed stored values with empty drafts", () => {
    const restored = restoreDemoDrafts(
      JSON.stringify({
        version: 1,
        drafts: {
          [goalIds[0]]: {
            score: 8,
            noDataReason: null,
            fidelityStatus: null,
            note: "",
          },
        },
      }),
      goalIds,
    );

    expect(restored).toEqual(createEmptyDemoDrafts(goalIds));
    expect(restoreDemoDrafts("not-json", goalIds)).toEqual(
      createEmptyDemoDrafts(goalIds),
    );
  });

  it("stores ND as a null submitted score with its reason", () => {
    const drafts = createCompleteDrafts();

    const submission = createDemoSubmission(
      DEMO_SESSION,
      drafts,
      "synthetic-submission-1",
      "2026-09-30T16:00:00.000Z",
    );

    expect(submission.observations[0]).toMatchObject({
      score: null,
      noDataReason: "NO_OPPORTUNITY",
    });
    expect(submission.observations[2]).toMatchObject({
      score: 0,
      noDataReason: null,
    });
  });

  it("starts a safe submission list when prior storage is malformed", () => {
    const drafts = createCompleteDrafts();
    const submission = createDemoSubmission(
      DEMO_SESSION,
      drafts,
      "synthetic-submission-1",
      "2026-09-30T16:00:00.000Z",
    );
    const stored = JSON.parse(appendDemoSubmission("not-json", submission));

    expect(stored).toEqual({ version: 1, submissions: [submission] });
  });

  it("restores valid submissions and rejects malformed observations", () => {
    const submission = createDemoSubmission(
      DEMO_SESSION,
      createCompleteDrafts(),
      "synthetic-submission-1",
      "2026-09-30T16:00:00.000Z",
    );
    const invalidSubmission = {
      ...submission,
      id: "synthetic-submission-invalid",
      observations: [
        {
          ...submission.observations[0],
          score: null,
          noDataReason: null,
        },
      ],
    };

    expect(
      restoreDemoSubmissions(
        JSON.stringify({
          version: 1,
          submissions: [submission, invalidSubmission],
        }),
      ),
    ).toEqual([submission]);
  });

  it("rejects stored fidelity that does not match the strategy snapshot", () => {
    const submission = createDemoSubmission(
      DEMO_SESSION,
      createCompleteDrafts(),
      "synthetic-submission-1",
      "2026-09-30T16:00:00.000Z",
    );
    const invalidSubmission = {
      ...submission,
      observations: submission.observations.map((observation, index) =>
        index === 0
          ? { ...observation, fidelityStatus: null }
          : observation,
      ),
    };

    expect(
      restoreDemoSubmissions(
        JSON.stringify({ version: 1, submissions: [invalidSubmission] }),
      ),
    ).toEqual([]);
  });

  it("drops malformed saved submissions before appending a new one", () => {
    const submission = createDemoSubmission(
      DEMO_SESSION,
      createCompleteDrafts(),
      "synthetic-submission-1",
      "2026-09-30T16:00:00.000Z",
    );
    const stored = JSON.parse(
      appendDemoSubmission(
        JSON.stringify({ version: 1, submissions: [{ id: "bad-data" }] }),
        submission,
      ),
    );

    expect(stored.submissions).toEqual([submission]);
  });

  it("refuses to create an incomplete submission", () => {
    expect(() =>
      createDemoSubmission(
        DEMO_SESSION,
        createEmptyDemoDrafts(goalIds),
        "synthetic-submission-1",
        "2026-09-30T16:00:00.000Z",
      ),
    ).toThrow("Cannot submit an incomplete synthetic session.");
  });
});

describe("observation date drafts", () => {
  it("retains the chosen date with the matching student's draft", () => {
    const serialized = serializeDemoDrafts(createEmptyDemoDrafts(goalIds), "2026-11-01", "student-a");
    expect(restoreObservationDate(serialized, "student-a", "2026-12-06")).toBe("2026-11-01");
    expect(restoreObservationDate(serialized, "student-b", "2026-12-06")).toBe("2026-12-06");
    expect(restoreObservationDate(serializeDemoDrafts({}, "", "student-a"), "student-a", "2026-12-06")).toBe("");
  });
  it("defaults older or unavailable drafts to today", () => {
    for (const serialized of [null, "bad json", serializeDemoDrafts(createEmptyDemoDrafts(goalIds))]) {
      expect(restoreObservationDate(serialized, "student-a", "2026-12-06")).toBe("2026-12-06");
    }
  });
});

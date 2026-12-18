"use client";

import { observationScoreLabel } from "@/domain/observation-labels";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Correction } from "@/data/observation-corrections";
import { dateTimeInTimeZone, localDateTimeInTimeZone } from "@/data/timezone";
import { NO_DATA_REASONS, STRATEGY_FIDELITY_STATUSES } from "@/domain/scoring";

export type HistoryObservation = {
  id: string; objective: string; score: number | null; noDataReason: string | null;
  strategyName: string | null; fidelityStatus: string | null; note: string | null;
};
export type HistoryVisit = { id: string; occurredAt: string; updatedAt: string; scorerName: string; observations: HistoryObservation[] };
type Correct = (sessionId: string, token: string, input: Correction) => Promise<{ error?: string }>;

function ObservationEditor({ observation, save, disabled }: { observation: HistoryObservation; save: (input: Correction) => void; disabled: boolean }) {
  const [editing, setEditing] = useState(false);
  return <article className="history-observation">
    <p>{observation.objective}</p>
    <p><strong>{observationScoreLabel(observation.score, observation.noDataReason)}</strong>{observation.note ? ` · ${observation.note}` : ""}</p>
    {editing ? <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const score = String(form.get("score"));
      save({ kind: "observation", observationId: observation.id, entry: {
        ...(score === "ND" ? { score: null, noDataReason: String(form.get("reason")) as typeof NO_DATA_REASONS[number] } : { score: Number(score) as 0 | 1 | 2 | 3 | 4, noDataReason: null }),
        note: String(form.get("note")).trim() || null,
        fidelityStatus: observation.strategyName || observation.fidelityStatus ? String(form.get("fidelity")) as typeof STRATEGY_FIDELITY_STATUSES[number] : null,
      } });
    }} className="correction-form">
      <label>Score<select name="score" defaultValue={observation.score ?? "ND"}>{[4, 3, 2, 1, 0, "ND"].map((score) => <option key={score}>{score}</option>)}</select></label>
      <label>No-data reason (when ND)<select name="reason" defaultValue={observation.noDataReason ?? "GOAL_NOT_OBSERVED"}>{NO_DATA_REASONS.map((reason) => <option value={reason} key={reason}>{reason.replaceAll("_", " ").toLowerCase()}</option>)}</select></label>
      {observation.fidelityStatus ? <label>Strategy use: {observation.strategyName ?? "Saved strategy"}<select name="fidelity" defaultValue={observation.fidelityStatus}>{STRATEGY_FIDELITY_STATUSES.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ").toLowerCase()}</option>)}</select></label> : null}
      <label className="wide-field">Observation note<textarea name="note" maxLength={1000} defaultValue={observation.note ?? ""} /></label>
      <button className="primary-action" disabled={disabled} type="submit">Save observation</button>
      <button className="secondary-action" disabled={disabled} type="button" onClick={() => setEditing(false)}>Cancel</button>
    </form> : <button className="secondary-action" type="button" disabled={disabled} onClick={() => setEditing(true)}>Edit observation</button>}
    <button className="danger-action" disabled={disabled} type="button" onClick={() => save({ kind: "delete-observation", observationId: observation.id })}>Delete observation</button>
  </article>;
}

function Visit({ visit, studentName, timeZone, correct, initiallyOpen }: { visit: HistoryVisit; studentName: string; timeZone: string; correct: Correct; initiallyOpen: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const date = new Intl.DateTimeFormat("en-US", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(visit.occurredAt));
  const save = (input: Correction) => {
    if (input.kind === "delete-visit" && !window.confirm(`Delete ${studentName}'s visit on ${date}? This removes all ${visit.observations.length} observations:\n${visit.observations.map((row) => row.objective).join("\n")}`)) return;
    if (input.kind === "delete-observation") {
      const row = visit.observations.find((row) => row.id === input.observationId);
      if (!window.confirm(`Delete this observation for ${studentName} on ${date}?\n${row?.objective}\n${visit.observations.length === 1 ? "This also removes the empty visit." : "Other observations in this visit will remain."}`)) return;
    }
    setError(""); setSuccess("");
    startTransition(async () => {
      try {
        const result = await correct(visit.id, visit.updatedAt, input);
        if (result.error) setError(result.error);
        else { setSuccess("Changes saved."); router.refresh(); }
      } catch { setError("The correction could not be saved. Please try again."); }
    });
  };
  return <details className="visit-card" id={`visit-${visit.id}`} open={initiallyOpen || undefined}>
    <summary><strong>{date}</strong><span>{visit.scorerName} · {visit.observations.length} observations · {visit.observations.map((row) => observationScoreLabel(row.score, row.noDataReason)).join(", ")}</span></summary>
    <div className="visit-content" aria-busy={pending}>
      {error ? <p role="alert">{error} <button className="secondary-action" onClick={() => router.refresh()}>Reload</button></p> : null}
      {success ? <p role="status">{success}</p> : null}
      <form key={visit.updatedAt} className="correction-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); try { save({ kind: "date", occurredAt: dateTimeInTimeZone(String(data.get("occurredAt")), timeZone).toISOString() }); } catch (error) { setError(error instanceof Error ? error.message : "Enter a valid date and time."); } }}>
        <label>Visit date and time <small>Timezone: {timeZone}.</small><input name="occurredAt" type="datetime-local" required defaultValue={localDateTimeInTimeZone(new Date(visit.occurredAt), timeZone)} /></label>
        <button className="secondary-action" disabled={pending} type="submit">Save date</button>
      </form>
      {visit.observations.map((observation) => <ObservationEditor key={`${observation.id}:${visit.updatedAt}`} observation={observation} save={save} disabled={pending} />)}
      <button type="button" className="danger-action" disabled={pending} onClick={() => save({ kind: "delete-visit" })}>Delete entire visit</button>
    </div>
  </details>;
}

export function VisitHistory({ visits, studentName, timeZone, correct, selectedVisit }: { visits: HistoryVisit[]; studentName: string; timeZone: string; correct: Correct; selectedVisit?: string }) {
  return <section className="report-card" aria-labelledby="visit-history-title"><h2 id="visit-history-title">Visit history</h2><p>Open a visit to correct a score, change its date, or remove duplicate data.</p>
    {visits.length ? visits.map((visit) => <Visit key={`${visit.id}:${selectedVisit === visit.id}`} visit={visit} studentName={studentName} timeZone={timeZone} correct={correct} initiallyOpen={selectedVisit === visit.id} />) : <p>No visits in this period.</p>}
  </section>;
}

import { reportKey, type StudentReport } from "@/reporting/student-report";

export function ReportGrid({ report }: { report: StudentReport }) {
  return <section aria-labelledby="report-preview-title" className="report-card">
    <h2 id="report-preview-title">Progress at a glance</h2>
    <p>Scores by day. Multiple scores on the same day are shown in recorded order.</p>
    {!report.dates.length ? <p>No observations recorded in this period. Choose another month or record observations.</p> : null}
    {report.dates.length > 2 ? <p className="grid-scroll-hint">Swipe or scroll across the table to see every date.</p> : null}
    <div className="table-scroll"><table className="objective-grid"><caption className="sr-only">{report.studentName}: {report.start} to {report.end}</caption>
      <thead><tr><th scope="col">Objective</th>{report.dates.map((date) => <th scope="col" key={date}><time dateTime={date}>{date.slice(5).replace("-", "/")}</time></th>)}</tr></thead>
      <tbody>{report.goals.map((goal) => <tr key={goal.key}><th scope="row"><small>{goal.domain} · Version {goal.version}</small><p>{goal.objective}</p></th>{report.dates.map((date) => <td key={date}>{goal.cells[date]?.join(", ") || "—"}</td>)}</tr>)}</tbody>
    </table></div>
    <details className="report-key"><summary>What do the scores mean?</summary><ul>{reportKey.map((line) => <li key={line}>{line}</li>)}</ul></details>
  </section>;
}

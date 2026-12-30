import type { GoalFeedback } from "@/lib/goal-feedback";

export function GoalFeedbackCard({ feedback }: { feedback: GoalFeedback }) {
  return <article className={`p-goalfb ${feedback.tone}`}>
    <span className="p-overline">VOOR JE DOEL</span> <em className="p-goalfb-chip">{feedback.tone === "good" ? "Goed" : "Let op"}</em>
    <h3>{feedback.headline}</h3>
    {feedback.points.length > 0 && <ul>{feedback.points.map((point) => <li key={point}>{point}</li>)}</ul>}
  </article>;
}

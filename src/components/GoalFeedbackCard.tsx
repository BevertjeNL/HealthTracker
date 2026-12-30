import type { GoalFeedback } from "@/lib/goal-feedback";

export function GoalFeedbackCard({ feedback }: { feedback: GoalFeedback }) {
  return <article className={`p-goalfb ${feedback.tone}`}>
    <span className="p-overline">VOOR JE DOEL</span>
    <h3>{feedback.headline}</h3>
    <ul>{feedback.points.map((point) => <li key={point}>{point}</li>)}</ul>
    <p>{feedback.next}</p>
  </article>;
}

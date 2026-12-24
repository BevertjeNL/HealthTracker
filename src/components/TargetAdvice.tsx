import type { TargetJudgment } from "@/lib/goal-time";

export function TargetAdvice({ judgment }: { judgment: TargetJudgment }) {
  return <p className={`k-verdict k-verdict-${judgment.level}`}><b>{judgment.label}.</b> {judgment.text}</p>;
}

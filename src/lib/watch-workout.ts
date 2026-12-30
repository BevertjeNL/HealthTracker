export function watchWorkout(detail: string) {
  if (!/\d+\s*×\s*\d+(?:[.,]\d+)?\s*(?:min\b|seconden|m\b|km\b)/i.test(detail)) return null;
  const steps = detail.split(" · ").map((part) => part.trim().replace(/\. Samen.*$/i, "")).filter(Boolean);
  if (steps.length < 3) return null;
  return steps;
}

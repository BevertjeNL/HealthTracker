import { STATUS_LABEL, type RunVerdicts } from "@/lib/run-verdicts";

export function RunVerdictPanel({ verdicts, next }: { verdicts: RunVerdicts; next: string | null }) {
  return <section className="p-verdicts" aria-labelledby="verdict-title">
    <header className={verdicts.status}><h2 id="verdict-title">{verdicts.headline}</h2>{verdicts.target && <p>{verdicts.target}</p>}</header>
    <ul>{verdicts.items.map((item) => <li key={item.key} className={item.status}>
      <span className="p-verdict-label">{item.label}</span>
      <strong>{item.value}</strong>
      <em>{STATUS_LABEL[item.status]}</em>
      <p>{item.conclusion}</p>
    </li>)}</ul>
    {(verdicts.advice.length > 0 || next) && <div className="p-verdict-advice">
      <h3>Wat je nu doet</h3>
      <ul>{verdicts.advice.map((item) => <li key={item}>{item}</li>)}{next && <li>{next}</li>}</ul>
    </div>}
  </section>;
}

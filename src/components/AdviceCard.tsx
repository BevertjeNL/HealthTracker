import Link from "next/link";
import type { AdviceCard as Card } from "@/lib/advice";

/** Volledige kaart: oordeel, wat de cijfers zeggen en wat je ermee doet. */
export function AdviceCard({ card, id }: { card: Card; id?: string }) {
  return <article className={`p-advice p-advice-${card.tone}`} id={id}>
    <header><span className="p-overline">{card.title.toUpperCase()}</span><h2><i className="p-dot" aria-hidden="true" />{card.verdict}</h2></header>
    <ul className="p-advice-analysis">{card.analysis.map((line) => <li key={line}>{line}</li>)}</ul>
    <div className="p-advice-tips"><b>Wat je ermee doet</b><ul>{card.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul></div>
  </article>;
}

/** Compacte kaart voor het dashboard: oordeel en één tip. */
export function AdviceGlance({ card, href }: { card: Card; href: string }) {
  return <Link href={href} className={`p-glance p-glance-${card.tone}`}>
    <span className="p-overline">{card.title.toUpperCase()}</span>
    <h3><i className="p-dot" aria-hidden="true" />{card.verdict}</h3>
    <p>{card.tips[0]}</p>
    <span className="p-glance-more">Bekijk de analyse →</span>
  </Link>;
}

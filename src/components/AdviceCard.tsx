import Link from "next/link";
import type { AdviceCard as Card } from "@/lib/advice";

function Facts({ items }: { items: Card["facts"] }) {
  if (!items.length) return null;
  return <dl className="p-facts">{items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>;
}

/** Volledige kaart: oordeel, de cijfers en alleen zo nodig wat je doet. */
export function AdviceCard({ card, id }: { card: Card; id?: string }) {
  return <article className={`p-advice p-advice-${card.tone}`} id={id}>
    <header><span className="p-overline">{card.title.toUpperCase()}</span><h2><i className="p-dot" aria-hidden="true" />{card.verdict}</h2></header>
    <Facts items={card.facts} />
    {card.tips.length > 0 && <div className="p-advice-tips"><ul>{card.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul></div>}
  </article>;
}

/** Compacte kaart voor het dashboard. */
export function AdviceGlance({ card, href }: { card: Card; href: string }) {
  return <Link href={href} className={`p-glance p-glance-${card.tone}`}>
    <span className="p-overline">{card.title.toUpperCase()}</span>
    <h3><i className="p-dot" aria-hidden="true" />{card.verdict}</h3>
    <Facts items={card.facts.slice(0, 3)} />
  </Link>;
}

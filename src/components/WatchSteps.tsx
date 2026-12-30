import type { WatchPlan } from "@/lib/watch-plan";

/** Exact input for the Work-out app on Apple Watch. */
export function WatchSteps({ plan }: { plan: WatchPlan }) {
  return <details className="p-watch">
    <summary>Zet dit op je Apple Watch</summary>
    {"distance" in plan ? <ol>
      <li>Open de app <b>Work-out</b> en ga naar <b>Hardlopen buiten</b>.</li>
      <li>Tik op de doelknop (rechtsboven) en kies <b>Afstand</b>.</li>
      <li>Voer in: <b>{plan.distance}</b> en start.</li>
    </ol> : <>
      <ol>
        <li>Open de app <b>Work-out</b> en ga naar <b>Hardlopen buiten</b>.</li>
        <li>Tik op de doelknop (rechtsboven), kies <b>Aangepast</b> en maak een nieuwe workout.</li>
        <li>Voer onderstaande onderdelen in deze volgorde in. Gebruik <b>Voeg toe</b> voor Inspanning en Herstel.</li>
      </ol>
      <div className="p-watch-blocks">{plan.blocks.map((block, index) => <div className="p-watch-block" key={index}>
        {block.repeat > 1 && <p className="p-watch-repeat">Herhalingen: <b>{block.repeat}</b></p>}
        {block.steps.map((step) => <dl key={step.part}><dt>{step.part}</dt><dd>Doel: <b>{step.goal}</b></dd><dd>Melding: <b>{step.alert}</b></dd></dl>)}
      </div>)}</div>
      <p>Klaar? Geef hem de naam <b>{plan.name}</b> en kies <b>Maak workout</b>.</p>
    </>}
  </details>;
}

import { anteriorData, posteriorData, type BodyPart } from '../data/bodymap'
import { heat } from '../domain/fatigue'

function Figure({ parts, label, scores }: { parts: BodyPart[]; label: string; scores: Map<string, number> }) {
  return (
    <figure className="bodymap-fig">
      <svg viewBox="0 0 100 200" role="img" aria-label={`${label} view`}>
        {parts.flatMap((p) => p.svgPoints.map((pts, i) => (
          <polygon key={`${p.muscle}-${i}`} data-region={p.muscle} points={pts} style={{ fill: heat(scores.get(p.muscle) ?? 0) }} />
        )))}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  )
}

/** Front and back body outlines, each muscle group tinted by its fatigue score. */
export function BodyMap({ scores }: { scores: Map<string, number> }) {
  return (
    <div className="bodymap">
      <Figure parts={anteriorData} label="Front" scores={scores} />
      <Figure parts={posteriorData} label="Back" scores={scores} />
    </div>
  )
}

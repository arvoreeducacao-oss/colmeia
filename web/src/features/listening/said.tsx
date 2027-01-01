import { pieceNote } from './report-forms.js'
import type { Piece } from './report-open.js'

export function Said({ mine, by, piece }: { mine: boolean; by: string; piece: Piece }) {
  return (
    <li className={mine ? 'rpt-said is-mine' : 'rpt-said'}>
      {piece.kind === 'text' ? (
        <p className="rpt-bubble e-copyable">{piece.text}</p>
      ) : (
        <p className="rpt-bubble is-shut">{pieceNote(piece)}</p>
      )}
      <p className="rpt-by">{by}</p>
    </li>
  )
}

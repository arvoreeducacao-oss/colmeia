import { createRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CalendarDialog } from './calendar.js'
import { CalendarSheetContext } from './calendar-sheet.js'

const nothing = () => undefined

const show = (sheet: boolean) =>
  renderToStaticMarkup(
    <CalendarSheetContext.Provider value={sheet}>
      <CalendarDialog
        label="Escolher data"
        anchor={createRef<HTMLElement>()}
        inside={[]}
        marks={{ start: null, end: null }}
        initial="2026-12-16"
        today="2026-12-16"
        bounds={{}}
        onPick={nothing}
        onClose={nothing}
      />
    </CalendarSheetContext.Provider>,
  )

describe('where the calendar opens', () => {
  it('opens beside the field on a wide screen', () => {
    expect(show(false)).toContain('class="e-pop e-cal"')
  })

  it('leaves the field and opens as a sheet inside the phone frame', () => {
    expect(show(true)).not.toContain('e-pop')
  })
})

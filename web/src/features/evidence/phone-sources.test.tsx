import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { type EvidenceSourcesView, exampleEvidenceSources } from './api.js'
import { sourcesLine, TeamSources } from './phone-sources.js'

const withTeam = (sources: NonNullable<EvidenceSourcesView['team']>['sources']): EvidenceSourcesView => ({
  ...exampleEvidenceSources(),
  team: { sources, editable: true },
})
const show = (view: EvidenceSourcesView) =>
  renderToStaticMarkup(<TeamSources view={view} onSaved={() => undefined} />)

describe('the evidence sources of a team on the phone', () => {
  it('sums up the choice in the row that opens it', () => {
    expect(sourcesLine(withTeam(null))).toBe('Usa as da empresa')
    expect(sourcesLine(withTeam(['zumzum', 'slack']))).toBe('Zum-Zum, Slack')
    expect(sourcesLine(withTeam([]))).toBe('Nenhuma fonte marcada')
  })

  it('only reads the sources while the team uses the ones of the company', () => {
    const html = show(withTeam(null))
    expect(html).not.toContain('role="checkbox"')
    expect(html).toContain('Zum-Zum')
    expect(html.match(/Ainda não ligada/g)).toHaveLength(1)
  })

  it('lets the leader mark each source after choosing for the team', () => {
    const html = show(withTeam(['zumzum', 'slack']))
    expect(html.match(/role="checkbox" aria-checked="true"/g)).toHaveLength(2)
    expect(html.match(/role="checkbox" aria-checked="false"/g)).toHaveLength(2)
  })
})

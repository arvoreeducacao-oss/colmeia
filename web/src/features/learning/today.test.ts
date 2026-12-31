import { describe, expect, it } from 'vitest'
import { mineExample } from './example-data.js'
import { trackItems } from './today.js'

describe('tracks in Hoje', () => {
  const [security] = mineExample.tracks
  if (!security) throw new Error('the example has a track')

  it('opens the next lesson of each required track that is not finished', () => {
    const items = trackItems({ tracks: [security] })
    expect(items).toMatchObject([
      {
        title: 'Link e login falso',
        detail: 'Segurança, 2 de 28 lições feitas',
        to: '/me/tracks/security/lessons/email-link',
        action: 'Continuar',
      },
    ])
    expect(trackItems({ tracks: [{ ...security, required: false }] })).toEqual([])
    expect(trackItems({ tracks: [{ ...security, completed: true }] })).toEqual([])
  })

  it('opens the track itself when no lesson is the next one, and says the deadline', () => {
    const free = {
      ...security,
      dueOn: '2026-12-22',
      units: security.units.map((unit) => ({
        ...unit,
        lessons: unit.lessons.map((lesson) => ({ ...lesson, state: 'open' as const })),
      })),
    }
    const [item] = trackItems({ tracks: [free] })
    expect(item).toMatchObject({ title: 'Segurança', to: '/me/tracks?track=security', due: '2026-12-22' })
    expect(item?.lead).toMatchObject({
      text: 'Segurança, 2 de 28 lições feitas. O prazo é 22 de dez.',
    })
  })
})

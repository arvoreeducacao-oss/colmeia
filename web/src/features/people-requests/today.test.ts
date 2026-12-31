import { describe, expect, it } from 'vitest'
import { examplePeopleRequests } from './example.js'
import { peopleRequestItems } from './today.js'

describe('requests to the people team in Hoje', () => {
  it('lists only the ones that wait for the person', () => {
    expect(peopleRequestItems(examplePeopleRequests())).toMatchObject([
      {
        title: 'Acesso à plataforma para os meus pais',
        detail: 'GEN-12, espera a sua resposta',
        to: '/me/requests',
      },
    ])
  })
})

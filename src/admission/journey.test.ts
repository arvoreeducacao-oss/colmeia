import { afterEach, describe, expect, it } from 'vitest'
import { northwind } from '../organization/fixture.js'
import { loadOrganization, setOrganization } from '../organization/index.js'
import { answerInputSchema, fillTemplate, PLACEHOLDER, ruleReading, withPay } from './journey.ts'
import { journeyDocuments, journeySteps } from './journey-starter.ts'

afterEach(() => setOrganization(loadOrganization({})))

describe('onboarding journey', () => {
  it('fills the template with the person and the leader', () => {
    expect(fillTemplate(' Oi, {nome}! Fale com {lideranca}. ', { name: 'Rafa', leader: 'Marcos' })).toBe(
      'Oi, Rafa! Fale com Marcos.',
    )
    expect(fillTemplate('Fale com {lideranca}.', { name: 'Rafa', leader: null })).toBe(
      'Fale com sua liderança.',
    )
  })

  it('flags a low score and stays quiet on good answers', () => {
    expect(
      ruleReading({ values: { feeling: 4, clarity: 5, welcome: 4 }, text: null, answeredAt: '' }).concern,
    ).toBe(false)
    const reading = ruleReading({
      values: { feeling: 2, clarity: 4, welcome: 1 },
      text: null,
      answeredAt: '',
    })
    expect(reading.concern).toBe(true)
    expect(reading.summary).toContain('Como você está se sentindo neste começo?')
    expect(reading.summary).toContain('Você se sente parte do time?')
  })

  it('needs every scale answer in range', () => {
    expect(answerInputSchema.safeParse({ values: { feeling: 3, clarity: 3, welcome: 3 } }).success).toBe(true)
    expect(answerInputSchema.safeParse({ values: { feeling: 3, clarity: 3 } }).success).toBe(false)
    expect(answerInputSchema.safeParse({ values: { feeling: 6, clarity: 3, welcome: 3 } }).success).toBe(
      false,
    )
    expect(
      answerInputSchema.safeParse({ values: { feeling: 3, clarity: 3, welcome: 3, extra: 3 } }).success,
    ).toBe(false)
  })

  it('fills the company, start date and work email of the person', () => {
    setOrganization(northwind)
    const body = '{empresa} {cnpj} {dia_pagamento} {email_trabalho} {data_inicio}'
    expect(
      fillTemplate(body, {
        name: 'Rafa',
        leader: null,
        company: northwind.companies[1],
        workEmail: 'rafa@labs.northwind.example',
        startDate: '2027-02-01',
      }),
    ).toBe(
      'Northwind Labs 11.444.777/0001-61 o salário cai no dia 5 de cada mês rafa@labs.northwind.example 01/02/2027',
    )
    expect(fillTemplate('{empresa} {cnpj}', { name: 'Rafa', leader: null })).toBe(
      'Northwind 11.222.333/0001-81',
    )
    expect(fillTemplate('{remuneracao}', { name: 'Rafa', leader: null })).toBe('{remuneracao}')
  })

  it('asks for the company facts that no setting gives, so the message waits for a person', () => {
    const text = fillTemplate('{empresa} {cnpj} {dia_pagamento}', { name: 'Rafa', leader: null })
    expect(text).toBe('empresa [cole aqui o CNPJ da empresa] [cole aqui o dia do pagamento]')
    expect(PLACEHOLDER.test(text)).toBe(true)
  })

  it('puts the pay only in the text that goes out', () => {
    expect(withPay('Salário: {remuneracao}', '7500')).toBe('Salário: R$ 7.500,00')
    expect(withPay('Salário: {remuneracao}', null)).toBe('Salário: [valor a confirmar]')
    expect(withPay('Sem valor', '7500')).toBe('Sem valor')
  })

  it('ships templates that wait for Gente before reaching anyone', () => {
    expect(journeyDocuments.some((document) => /primeiro dia/i.test(document.title))).toBe(false)
    expect(
      journeyDocuments.filter((document) => PLACEHOLDER.test(document.body)).map((d) => d.title),
    ).toEqual(['Vídeos de onboarding'])
    const outward = journeySteps.filter((step) => step.action !== 'hand_to_probation')
    expect(outward.every((step) => step.approval === 'people_team' && step.until === false)).toBe(true)
  })
})

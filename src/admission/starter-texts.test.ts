import { describe, expect, it } from 'vitest'
import { offboardingStarters } from '../offboarding/starters.js'
import { emailNames, emailSubject } from './email-starter.js'
import { PLACEHOLDER } from './journey-starter.js'
import { admissionStarters } from './starters.js'

const bodyOf = (contract: 0 | 1, title: string) =>
  admissionStarters[contract]?.definition.documents.find((document) => document.title === title)?.body ?? ''

describe('the texts a new installation starts with', () => {
  it('leaves what only the company knows for a person to fill', () => {
    for (const title of [emailNames.medicalExam, emailNames.bankAccount, emailNames.essentials])
      expect(PLACEHOLDER.test(bodyOf(0, title))).toBe(true)
  })

  it('names no address outside the settings', () => {
    const texts = JSON.stringify([admissionStarters, offboardingStarters()])
    expect(texts).not.toMatch(/https?:\/\/|@[a-z]/)
  })

  it('keeps the subject of a step that names the bank or the account', () => {
    expect(emailSubject(emailNames.bankAccount)).toBe('A sua conta do salário')
    expect(emailSubject('E-mail da conta no Banco Exemplo')).toBe('A sua conta no Banco Exemplo')
    expect(emailSubject(emailNames.workEmail)).toBe('A sua conta de e-mail')
    expect(emailSubject('E-mail do acesso à conta da Northwind')).toBe('A sua conta de e-mail')
    expect(emailSubject(emailNames.proposal)).toBe('A sua proposta')
    expect(emailSubject('Um passo da casa')).toBe('Um passo da casa')
  })
})

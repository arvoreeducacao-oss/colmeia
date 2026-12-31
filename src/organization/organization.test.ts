import { afterEach, describe, expect, it } from 'vitest'
import { northwind } from './fixture.js'
import { companyOf, loadOrganization, mainCompany, organization, setOrganization } from './index.js'

afterEach(() => setOrganization(loadOrganization({})))

const company = { key: 'northwind', name: 'Northwind' }

describe('the organization settings', () => {
  it('works with no setting at all, as one unnamed company', () => {
    expect(loadOrganization({})).toEqual({
      name: 'empresa',
      companies: [{ key: 'main', name: 'empresa', emailDomains: [] }],
      exitPlatform: null,
      signatureGuideUrl: null,
      internshipAgency: null,
      manualRevocations: [],
      salesExercise: {
        customer: 'company',
        product: 'a product for companies in Brazil',
        label: { one: 'empresa', many: 'empresas' },
      },
    })
  })

  it('takes the name of the only company from the organization', () => {
    expect(loadOrganization({ ORG_NAME: ' Northwind ' }).companies).toEqual([
      { key: 'main', name: 'Northwind', emailDomains: [] },
    ])
  })

  it('tells the company by the exact domain of the work e-mail, and falls back to the first one', () => {
    setOrganization(northwind)
    expect(organization().name).toBe('Northwind')
    expect(companyOf('Ana@Labs.Northwind.example').key).toBe('northwind-labs')
    expect(companyOf('ana@northwind.example').key).toBe('northwind')
    expect(companyOf('ana@other-labs.northwind.example')).toBe(mainCompany())
    expect(companyOf(null)).toBe(mainCompany())
  })

  it('reads the exit platform and names its action when the setting does not', () => {
    expect(northwind.exitPlatform).toMatchObject({
      action: 'prepare_platform_exit',
      name: 'plataforma da Northwind',
    })
    expect(northwind.manualRevocations).toEqual(['Design tool', 'Notes tool'])
  })

  it('fills what the sales exercises do not say', () => {
    expect(
      loadOrganization({ SALES_EXERCISE: JSON.stringify({ customer: 'clinic' }) }).salesExercise,
    ).toEqual({
      customer: 'clinic',
      product: 'a product for companies in Brazil',
      label: { one: 'empresa', many: 'empresas' },
    })
    expect(() => loadOrganization({ SALES_EXERCISE: JSON.stringify({ customers: 'clinic' }) })).toThrow(
      'SALES_EXERCISE is not valid',
    )
  })

  it('stops at start when a setting is wrong', () => {
    expect(() => loadOrganization({ COMPANIES: '[' })).toThrow('COMPANIES is not valid JSON')
    expect(() => loadOrganization({ COMPANIES: '[]' })).toThrow('COMPANIES is not valid')
    expect(() => loadOrganization({ COMPANIES: JSON.stringify([company, company]) })).toThrow('repeated key')
    expect(() =>
      loadOrganization({ COMPANIES: JSON.stringify([{ ...company, signer: 'not an e-mail' }]) }),
    ).toThrow('COMPANIES is not valid')
    expect(() => loadOrganization({ EXIT_PLATFORM: JSON.stringify({ name: 'x' }) })).toThrow(
      'EXIT_PLATFORM is not valid',
    )
    expect(() => loadOrganization({ SIGNATURE_GUIDE_URL: 'http://brand.example' })).toThrow('https')
  })
})

import { describe, expect, it } from 'vitest'
import { companySystemsOf } from './company-systems.js'
import { accessSystemOf, executorsOf, loadAccountsConfig, readersOf } from './index.js'

const systems = JSON.stringify([
  { id: 'school-app', name: 'School App', icon: 'tree', lists: 'admins' },
  { id: 'writing', name: 'Writing' },
])

const env = {
  COMPANY_SYSTEMS: systems,
  SCHOOL_APP_COLMEIA_URL: 'https://platform.example.com/api/',
  SCHOOL_APP_COLMEIA_KEY: 'read-1',
  SCHOOL_APP_COLMEIA_WRITE_KEY: 'write-1',
  WRITING_COLMEIA_URL: 'https://writing.example.com',
  WRITING_COLMEIA_KEY: 'read-2',
  WRITING_COLMEIA_WRITE_KEY: 'ignored',
}

describe('the systems a company adds to Acessos', () => {
  it('has none by default', () => {
    expect(companySystemsOf({})).toEqual([])
  })

  it('reads each one with its own address and key, and only creates admins where it lists admins', () => {
    expect(companySystemsOf(env)).toEqual([
      {
        id: 'school-app',
        name: 'School App',
        icon: 'tree',
        lists: 'admins',
        reader: { baseUrl: 'https://platform.example.com/api', apiKey: 'read-1', accessHeaders: {} },
        executor: { baseUrl: 'https://platform.example.com/api', writeKey: 'write-1', readKey: 'read-1' },
      },
      {
        id: 'writing',
        name: 'Writing',
        icon: null,
        lists: 'users',
        reader: { baseUrl: 'https://writing.example.com', apiKey: 'read-2', accessHeaders: {} },
        executor: null,
      },
    ])
    const config = loadAccountsConfig(env)
    expect(readersOf(config).map((reader) => reader.systemId)).toEqual(['school-app', 'writing'])
    expect(executorsOf(config, null).map((executor) => executor.systemId)).toEqual(['school-app'])
  })

  it('keeps a system without credentials in the list, neither read nor written', () => {
    const [app] = companySystemsOf({ COMPANY_SYSTEMS: systems })
    expect(app).toMatchObject({ id: 'school-app', reader: null, executor: null })
  })

  it('names the system in Acessos the way the company does', () => {
    const company = companySystemsOf({ COMPANY_SYSTEMS: systems })
    const answered = { id: 'school-app', name: 'school-app', grant: true, revoke: true }
    expect(accessSystemOf(answered, company)).toEqual({ id: 'school-app', name: 'School App', icon: 'tree' })
    expect(accessSystemOf(answered)).toEqual({ id: 'school-app', name: 'school-app', icon: null })
  })

  it('stops at start when the setting is wrong', () => {
    expect(() => companySystemsOf({ COMPANY_SYSTEMS: '{' })).toThrow('COMPANY_SYSTEMS is not valid JSON')
    for (const wrong of [
      [{ id: 'google', name: 'Google' }],
      [{ id: 'Bad Id', name: 'Bad' }],
      [
        { id: 'app', name: 'App' },
        { id: 'app', name: 'App again' },
      ],
    ])
      expect(() => companySystemsOf({ COMPANY_SYSTEMS: JSON.stringify(wrong) })).toThrow(
        'COMPANY_SYSTEMS is not valid',
      )
    expect(() => companySystemsOf({ ...env, WRITING_COLMEIA_URL: 'http://writing.example.com' })).toThrow(
      'WRITING_COLMEIA_URL must be an https URL',
    )
  })
})

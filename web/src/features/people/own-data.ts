import type { PersonTab } from './person-page.js'

export const ownDataRoute = '/me/data'
export const ownTabRoute = (tab: PersonTab) =>
  tab === 'summary' ? ownDataRoute : `${ownDataRoute}?tab=${tab}`
export const contactRoute = `${ownDataRoute}/contact`
export const educationRoute = `${ownDataRoute}/education`
export const educationOf = (entryId: string) => `${educationRoute}?entry=${encodeURIComponent(entryId)}`

export const ownDataMessages = {
  tabs: {
    label: 'Partes da página',
    summary: 'Resumo',
    journey: 'Percurso',
    data: 'Pessoais',
    pay: 'Salário',
  },
  fields: { emergency_contact: 'Emergência' },
  contactSaved: 'Contato salvo.',
  education: {
    saved: 'Formação salva.',
    remove: 'Remover formação',
    removed: 'Formação removida.',
    loading: 'Carregando a formação',
  },
  pay: {
    show: 'Mostrar',
    hide: 'Esconder',
    mask: 'R$ •••••',
    masked: 'Valor escondido',
    since: 'Desde {date}',
  },
} as const

export const reportStatuses = ['received', 'in_review', 'closed'] as const
export type ReportStatus = (typeof reportStatuses)[number]

export const statusLabel: Record<ReportStatus, string> = {
  received: 'recebido',
  in_review: 'em análise',
  closed: 'encerrado',
}

export const MAX_REPORT_LENGTH = 20_000
export const MAX_MESSAGE_LENGTH = 5_000

const CHAR = '[A-HJ-NP-Z2-9]'
const keyPattern = new RegExp(`(?<![A-Z0-9-])(${CHAR}{4}-${CHAR}{4}-${CHAR}{4}-${CHAR}{4})(?![A-Z0-9-])`, 'i')
const protocolPattern = new RegExp(`(?<![A-Z0-9-])(${CHAR}{4}-${CHAR}{4})(?![A-Z0-9-])`, 'i')

export function findCodes(text: string): { protocol: string | null; key: string | null; rest: string } {
  const key = keyPattern.exec(text)?.[1] ?? null
  const withoutKey = key ? text.replace(key, ' ') : text
  const protocol = protocolPattern.exec(withoutKey)?.[1] ?? null
  const rest = (protocol ? withoutKey.replace(protocol, ' ') : withoutKey).replace(/\s+/g, ' ').trim()
  return { protocol: protocol?.toUpperCase() ?? null, key: key?.toUpperCase() ?? null, rest }
}

export type FollowView = {
  protocol: string
  status: ReportStatus
  receivedOn: string
  content: string
  messages: { author: 'reporter' | 'recipient'; text: string; at: string }[]
}

export type PageError = 'empty' | 'keep_one' | 'no_recipients' | 'not_found'

const prompt = 'Conte uma situação que você viveu ou viu no trabalho'
const readers = (names: string, count: number) =>
  `Só ${names} ${count === 1 ? 'lê' : 'leem'} os relatos. A liderança e quem administra a Colmeia não leem.`
const keepTitle = 'Guarde o protocolo e a chave'
const keepReason =
  'Com eles você lê as respostas e acrescenta o que quiser. Esta é a única vez que a chave aparece.'

export const pageText = {
  title: 'Canal de escuta',
  prompt,
  readers,
  intro: (names: string, count: number) => `${prompt}. ${readers(names, count)}`,
  anonymous:
    'Esta página não pede login e não guarda quem você é. Se quiser se identificar, escreva o seu nome no relato.',
  noRecipients: 'O canal de escuta ainda não tem quem receba os relatos. Procure o time de Gente.',
  textLabel: 'O que aconteceu',
  textHint: 'Quando, onde e quem estava envolvido. Escreva com as suas palavras.',
  exclude: 'Se o relato envolve alguém que recebe, marque quem não deve ler',
  send: 'Enviar relato',
  follow: 'Já fez um relato? Acompanhe aqui',
  sentTitle: 'Relato enviado',
  keepTitle,
  keepReason,
  keep: `${keepTitle}. ${keepReason}`,
  protocol: 'Protocolo',
  key: 'Chave',
  followTitle: 'Acompanhar um relato',
  open: 'Abrir',
  notFound: 'Não achei um relato com esse protocolo e essa chave.',
  received: (date: string, status: string) => `Recebido em ${date}. Situação: ${status}.`,
  yourReport: 'O seu relato',
  you: 'Você',
  them: 'Quem recebe',
  addLabel: 'Acrescentar uma mensagem',
  add: 'Enviar mensagem',
  added: 'Mensagem enviada.',
  empty: 'Escreva o relato antes de enviar.',
  keepOne: 'Deixe pelo menos uma pessoa para ler o relato.',
  back: 'Fazer outro relato',
}

export const joinNames = (names: readonly string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`

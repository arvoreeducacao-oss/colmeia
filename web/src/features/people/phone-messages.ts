export const phoneTeamMessages = {
  summary: {
    everyone: '.',
    vacation: ', {count} de férias.',
    out: ', {count} fora hoje.',
  },
  people: 'Pessoas',
  weeks: 'Conversas em 12 semanas',
  weeksHelp: {
    label: 'O que cada barra quer dizer',
    text: 'Cada barra é uma semana, da mais antiga à mais recente. Ela fica cheia quando você teve ao menos uma conversa com a pessoa. Conta 1:1 feita na agenda Google, reunião gravada pelo Zum-Zum, conversa direta no Slack e nota de Gente.',
  },
  areas: 'Do time',
  state: {
    more: '{text} e mais {count}',
    request: { vacation: 'Pedido de férias', day_off: 'Pedido de folga' },
    requests: '{count} pedidos para decidir',
    review: 'Avaliação para assinar',
    overdue: 'Experiência venceu em {date}',
    waiting: 'Experiência até {date}',
    running: 'Em experiência até {date}',
    away: { vacation: 'De férias até {date}', day_off: 'De folga até {date}', leave: 'Em afastamento' },
    awayToday: 'De folga hoje',
    quiet: { zero: 'Sem conversa', one: 'Sem conversa há 1 dia', other: 'Sem conversa há {count} dias' },
  },
  menu: {
    open: 'Mais ações do time',
    title: 'Time',
    opening: 'Pedir vaga',
  },
  change: {
    lead: 'A IA monta a proposta, Gente confere e a liderança acima de você aprova.',
    loading: 'Carregando as pessoas do seu time',
    sent: 'Proposta enviada. Gente confere e a sua liderança aprova.',
  },
  offboard: {
    search: 'Buscar no time',
    noMatch: 'Ninguém com “{text}”',
    note: 'Gente confere tipo, motivo e último dia antes de qualquer passo, e ninguém fica sabendo pela Colmeia antes da sua conversa.',
    none: 'Escolha ao menos uma pessoa',
  },
} as const

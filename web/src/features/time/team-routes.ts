export const teamTimeOffRoute = '/me/team/time-off'
export const requestParam = 'request'

export const teamRequestRoute = (id: string): string =>
  `${teamTimeOffRoute}?${requestParam}=${encodeURIComponent(id)}`

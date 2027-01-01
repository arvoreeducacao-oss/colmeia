export const inboxRoute = '/listening'
export const recoverOpening = 'recover'
export const recoverRoute = `${inboxRoute}?${recoverOpening}`
export const recoveryRoute = `${inboxRoute}/recovery`
export const recoverySetupRoute = `${recoveryRoute}/setup`

export const reportRoute = (id: string): string => `${inboxRoute}/reports/${encodeURIComponent(id)}`
export const requestRoute = (id: string): string => `${recoveryRoute}?request=${encodeURIComponent(id)}`

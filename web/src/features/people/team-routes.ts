export const teamRoute = '/me/team'
export const changeRoute = `${teamRoute}/change`
export const offboardingRoute = `${teamRoute}/offboarding`

const about = (route: string) => (personId: string) => `${route}?person=${encodeURIComponent(personId)}`

export const changeOf = about(changeRoute)
export const offboardingOf = about(offboardingRoute)
export const memberRoute = (personId: string) => `${teamRoute}/people/${encodeURIComponent(personId)}`
export const trialRoute = (personId: string) => `${memberRoute(personId)}/probation`

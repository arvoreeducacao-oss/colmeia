import { teamCyclesPath } from './performance-api.js'

export const myReviewsRoute = '/me/reviews'

export const closedRoute = (reviewId: string) => `${myReviewsRoute}/${reviewId}`

export const partParam = 'part'

export function selfRoute(reviewId: string, part?: string): string {
  const page = `${myReviewsRoute}/self/${reviewId}`
  return part === undefined ? page : `${page}?${partParam}=${encodeURIComponent(part)}`
}

export const reviewParam = 'review'

export const teamCycleRoute = (cycleId: string) => `${teamCyclesPath}/${encodeURIComponent(cycleId)}`

export const teamReviewRoute = (cycleId: string, reviewId: string) =>
  `${teamCycleRoute(cycleId)}?${reviewParam}=${encodeURIComponent(reviewId)}`

export const tellRoute = '/listening/new'
export const followRoute = '/listening/follow'

const routes: readonly string[] = [tellRoute, followRoute]

export const leavesNoTrace = (pathname: string): boolean => routes.includes(pathname.replace(/\/+$/, ''))

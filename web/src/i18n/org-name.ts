const fromPage = (name: string): string | null =>
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content.trim() || null

const capitalized = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1)

export const orgName = fromPage('org-name') ?? 'Northwind'

const one = fromPage('sales-customer') ?? 'empresa'
const many = fromPage('sales-customers') ?? 'empresas'

export const salesCustomer = { one, many, One: capitalized(one), Many: capitalized(many) }

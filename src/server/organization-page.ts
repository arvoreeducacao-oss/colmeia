import type { Organization } from '../organization/index.js'

const attribute = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

const meta = (name: string, content: string): string =>
  `<meta name="${name}" content="${attribute(content)}">`

export const withOrganization = (
  html: string,
  { name, salesExercise }: Pick<Organization, 'name' | 'salesExercise'>,
): string =>
  html.replace(
    '</head>',
    () =>
      `${meta('org-name', name)}${meta('sales-customer', salesExercise.label.one)}${meta('sales-customers', salesExercise.label.many)}</head>`,
  )

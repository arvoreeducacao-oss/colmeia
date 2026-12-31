import { z } from 'zod'

const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'not a domain')

const text = (max: number) => z.string().trim().min(1).max(max)

const companySchema = z.strictObject({
  key: text(40),
  name: text(80),
  taxId: text(40).optional(),
  payday: text(160).optional(),
  emailDomains: z.array(domainSchema).default([]),
  signer: z.string().trim().toLowerCase().pipe(z.email()).optional(),
})

const companiesSchema = z
  .array(companySchema)
  .min(1)
  .refine((items) => new Set(items.map((item) => item.key)).size === items.length, 'repeated key')

const exitPlatformSchema = z.strictObject({
  action: z
    .string()
    .regex(/^[a-z][a-z_]{0,59}$/)
    .default('prepare_platform_exit'),
  name: text(80),
  access: text(80),
  screen: text(160),
  effect: text(400).optional(),
  url: z.url({ protocol: /^https$/ }),
})

const salesExerciseSchema = z.strictObject({
  customer: text(40).default('company'),
  product: text(200).default('a product for companies in Brazil'),
  label: z.strictObject({ one: text(40), many: text(40) }).default({ one: 'empresa', many: 'empresas' }),
})

export type SalesExercise = z.infer<typeof salesExerciseSchema>
export type Company = z.infer<typeof companySchema>
export type ExitPlatform = z.infer<typeof exitPlatformSchema>

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

export type Organization = {
  name: string
  companies: readonly [Company, ...Company[]]
  exitPlatform: ExitPlatform | null
  signatureGuideUrl: string | null
  internshipAgency: string | null
  manualRevocations: readonly string[]
  salesExercise: SalesExercise
}

export const UNNAMED = 'empresa'

function jsonOf<T extends z.ZodType>(name: string, value: string | undefined, schema: T): z.infer<T> | null {
  if (!value?.trim()) return null
  let raw: unknown
  try {
    raw = JSON.parse(value)
  } catch {
    throw new Error(`${name} is not valid JSON`)
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) throw new Error(`${name} is not valid: ${z.prettifyError(parsed.error)}`)
  return parsed.data
}

export function loadOrganization(env: NodeJS.ProcessEnv = process.env): Organization {
  const name = env.ORG_NAME?.trim() || UNNAMED
  const [first, ...others] = jsonOf('COMPANIES', env.COMPANIES, companiesSchema) ?? []
  const guide = env.SIGNATURE_GUIDE_URL?.trim() || null
  if (guide && !guide.startsWith('https://')) throw new Error('SIGNATURE_GUIDE_URL must be https')
  return {
    name,
    companies: [first ?? { key: 'main', name, emailDomains: [] }, ...others],
    exitPlatform: jsonOf('EXIT_PLATFORM', env.EXIT_PLATFORM, exitPlatformSchema),
    signatureGuideUrl: guide,
    internshipAgency: env.INTERNSHIP_AGENCY?.trim() || null,
    manualRevocations: list(env.MANUAL_REVOCATIONS),
    salesExercise:
      jsonOf('SALES_EXERCISE', env.SALES_EXERCISE, salesExerciseSchema) ?? salesExerciseSchema.parse({}),
  }
}

let current: Organization = loadOrganization({})

export function setOrganization(organization: Organization): void {
  current = organization
}

export const organization = (): Organization => current

export const mainCompany = (): Company => current.companies[0]

export function companyOf(workEmail: string | null | undefined): Company {
  const domain = workEmail?.trim().toLowerCase().split('@')[1]
  return current.companies.find((company) => domain && company.emailDomains.includes(domain)) ?? mainCompany()
}

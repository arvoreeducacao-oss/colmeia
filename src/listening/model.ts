import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { MAX_MESSAGE_LENGTH, MAX_REPORT_LENGTH } from './public.js'

export const reportChannels = ['slack', 'web'] as const
export type ReportChannel = (typeof reportChannels)[number]

export const INTAKE_DAYS = 7

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const randomCode = (groups: number) =>
  Array.from({ length: groups }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),
  ).join('-')

export const newProtocol = () => randomCode(2)
export const newKey = () => randomCode(4)

export const accessHash = (protocol: string, key: string) =>
  createHash('sha256').update(`${protocol.toUpperCase()}:${key.toUpperCase()}`).digest('base64url')

export function sameHash(stored: string, protocol: string, key: string): boolean {
  const given = Buffer.from(accessHash(protocol, key))
  const expected = Buffer.from(stored)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export const reportText = z.string().trim().min(1).max(MAX_REPORT_LENGTH)
export const messageInputSchema = z.object({ text: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH) })
export const statusInputSchema = z.object({ status: z.enum(['in_review', 'closed']) })

export const intakeSchema = z.object({
  text: z.string().max(MAX_REPORT_LENGTH),
  excluded: z.array(z.uuid()).default([]),
})
export type Intake = z.infer<typeof intakeSchema>

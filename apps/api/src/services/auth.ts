import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64

export function hashPassword(password: string): { passwordHash: string; salt: string } {
  const salt = randomBytes(16).toString('hex')
  return { passwordHash: scryptSync(password, salt, KEY_LENGTH).toString('hex'), salt }
}

export function verifyPassword(password: string, passwordHash: string, salt: string): boolean {
  const candidate = scryptSync(password, salt, KEY_LENGTH)
  const stored = Buffer.from(passwordHash, 'hex')
  return stored.length === candidate.length && timingSafeEqual(stored, candidate)
}

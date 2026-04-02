import { prisma } from './prisma'
import { NextResponse } from 'next/server'
import crypto from 'crypto'

/**
 * Look up a device by its bearer token and return the device + household_id.
 * Returns null if the token is invalid.
 */
export async function authenticate(request) {
  const authHeader = request.headers.get('authorization')
  if (!authHeader?.startsWith('Bearer ')) return null

  const token = authHeader.slice(7)
  const device = await prisma.device.findUnique({
    where: { device_token: token },
    select: { id: true, household_id: true, device_name: true },
  })

  return device || null
}

/**
 * Helper: returns a 401 response.
 */
export function unauthorized() {
  return NextResponse.json({ error: 'Invalid or missing device token' }, { status: 401 })
}

/**
 * Generate a random 6-character uppercase invite code.
 */
export function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I to avoid confusion
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(chars.length)]
  }
  return code
}

/**
 * Generate a random 64-character hex device token.
 */
export function generateDeviceToken() {
  return crypto.randomBytes(32).toString('hex')
}

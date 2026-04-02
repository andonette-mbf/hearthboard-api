import { prisma } from '@/lib/prisma'
import { generateInviteCode, generateDeviceToken } from '@/lib/auth'
import { NextResponse } from 'next/server'

export async function POST(request) {
  const body = await request.json()
  const deviceName = body.device_name || 'My Phone'
  const householdName = body.household_name || 'My Household'

  // Generate a unique invite code (retry on collision)
  let inviteCode
  for (let i = 0; i < 5; i++) {
    inviteCode = generateInviteCode()
    const existing = await prisma.household.findUnique({ where: { invite_code: inviteCode } })
    if (!existing) break
  }

  const deviceToken = generateDeviceToken()

  const household = await prisma.household.create({
    data: {
      name: householdName,
      invite_code: inviteCode,
      devices: {
        create: {
          device_name: deviceName,
          device_token: deviceToken,
        },
      },
    },
  })

  return NextResponse.json({
    household_id: household.id,
    household_name: household.name,
    invite_code: inviteCode,
    device_token: deviceToken,
  })
}

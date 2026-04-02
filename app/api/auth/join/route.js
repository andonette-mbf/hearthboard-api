import { prisma } from '@/lib/prisma'
import { generateDeviceToken } from '@/lib/auth'
import { NextResponse } from 'next/server'

export async function POST(request) {
  const body = await request.json()
  const { invite_code, device_name } = body

  if (!invite_code) {
    return NextResponse.json({ error: 'Invite code is required' }, { status: 400 })
  }

  const household = await prisma.household.findUnique({
    where: { invite_code: invite_code.toUpperCase().trim() },
  })

  if (!household) {
    return NextResponse.json({ error: 'Invalid invite code' }, { status: 404 })
  }

  const deviceToken = generateDeviceToken()

  await prisma.device.create({
    data: {
      household_id: household.id,
      device_name: device_name || 'My Phone',
      device_token: deviceToken,
    },
  })

  return NextResponse.json({
    household_id: household.id,
    household_name: household.name,
    invite_code: household.invite_code,
    device_token: deviceToken,
  })
}

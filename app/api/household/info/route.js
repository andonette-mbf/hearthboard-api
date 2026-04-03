import { prisma } from '@/lib/prisma'
import { authenticate, unauthorized } from '@/lib/auth'
import { NextResponse } from 'next/server'

export async function GET(request) {
  const device = await authenticate(request)
  if (!device) return unauthorized()

  const household = await prisma.household.findUnique({
    where: { id: device.household_id },
    include: {
      devices: {
        select: { id: true, device_name: true, created_at: true },
        orderBy: { created_at: 'asc' },
      },
    },
  })

  if (!household) {
    return NextResponse.json({ error: 'Household not found' }, { status: 404 })
  }

  return NextResponse.json({
    id: household.id,
    name: household.name,
    invite_code: household.invite_code,
    devices: household.devices,
    your_device_id: device.id,
  })
}

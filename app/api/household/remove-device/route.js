import { prisma } from '@/lib/prisma'
import { authenticate, unauthorized } from '@/lib/auth'
import { NextResponse } from 'next/server'

export async function POST(request) {
  const device = await authenticate(request)
  if (!device) return unauthorized()

  const { device_id } = await request.json()
  if (!device_id) {
    return NextResponse.json({ error: 'device_id is required' }, { status: 400 })
  }

  // Can only remove devices from your own household
  const target = await prisma.device.findUnique({ where: { id: device_id } })
  if (!target || target.household_id !== device.household_id) {
    return NextResponse.json({ error: 'Device not found' }, { status: 404 })
  }

  // Don't allow removing yourself via this endpoint (use leave/delete instead)
  if (target.id === device.id) {
    return NextResponse.json({ error: 'Use leave or delete account to remove yourself' }, { status: 400 })
  }

  await prisma.device.delete({ where: { id: device_id } })

  return NextResponse.json({ ok: true })
}

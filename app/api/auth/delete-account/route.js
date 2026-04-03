import { prisma } from '@/lib/prisma'
import { authenticate, unauthorized } from '@/lib/auth'
import { NextResponse } from 'next/server'

export async function POST(request) {
  const device = await authenticate(request)
  if (!device) return unauthorized()

  const hid = device.household_id

  // Delete in order: children first, then parents
  // Child tables (cascade from parent, but being explicit)
  await prisma.seasonalProfileItem.deleteMany({ where: { profile: { household_id: hid } } })
  await prisma.seasonalProfile.deleteMany({ where: { household_id: hid } })
  await prisma.recipeIngredient.deleteMany({ where: { recipe: { household_id: hid } } })
  await prisma.recipe.deleteMany({ where: { household_id: hid } })
  await prisma.monthlyCategoryItem.deleteMany({ where: { category: { household_id: hid } } })
  await prisma.monthlyCategory.deleteMany({ where: { household_id: hid } })
  await prisma.weeklyListEntry.deleteMany({ where: { household_id: hid } })
  await prisma.item.deleteMany({ where: { household_id: hid } })
  await prisma.device.deleteMany({ where: { household_id: hid } })
  await prisma.household.delete({ where: { id: hid } })

  return NextResponse.json({ ok: true })
}

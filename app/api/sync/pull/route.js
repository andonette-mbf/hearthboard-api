import { prisma } from '@/lib/prisma'
import { authenticate, unauthorized } from '@/lib/auth'
import { NextResponse } from 'next/server'

export async function GET(request) {
  const device = await authenticate(request)
  if (!device) return unauthorized()

  const { searchParams } = new URL(request.url)
  const since = searchParams.get('since')
  const sinceDate = since ? new Date(since) : new Date(0) // epoch if no since

  const hid = device.household_id
  const where = { household_id: hid, updated_at: { gt: sinceDate } }

  const [items, weeklyList, monthlyCategories, recipes, seasonalProfiles] = await Promise.all([
    prisma.item.findMany({ where }),
    prisma.weeklyListEntry.findMany({ where }),
    prisma.monthlyCategory.findMany({ where }),
    prisma.recipe.findMany({ where }),
    prisma.seasonalProfile.findMany({ where }),
  ])

  // Child tables don't have household_id — filter through parent
  const categoryIds = monthlyCategories.map(c => c.id)
  const recipeIds = recipes.map(r => r.id)
  const profileIds = seasonalProfiles.map(p => p.id)

  // Also fetch child rows for parents changed since, OR child rows themselves changed since
  const [allCategoryIds, allRecipeIds, allProfileIds] = await Promise.all([
    prisma.monthlyCategory.findMany({ where: { household_id: hid }, select: { id: true } }),
    prisma.recipe.findMany({ where: { household_id: hid }, select: { id: true } }),
    prisma.seasonalProfile.findMany({ where: { household_id: hid }, select: { id: true } }),
  ])

  const [monthlyCategoryItems, recipeIngredients, seasonalProfileItems] = await Promise.all([
    prisma.monthlyCategoryItem.findMany({
      where: {
        category_id: { in: allCategoryIds.map(c => c.id) },
        updated_at: { gt: sinceDate },
      },
    }),
    prisma.recipeIngredient.findMany({
      where: {
        recipe_id: { in: allRecipeIds.map(r => r.id) },
        updated_at: { gt: sinceDate },
      },
    }),
    prisma.seasonalProfileItem.findMany({
      where: {
        profile_id: { in: allProfileIds.map(p => p.id) },
        updated_at: { gt: sinceDate },
      },
    }),
  ])

  return NextResponse.json({
    data: {
      items,
      weekly_list: weeklyList,
      monthly_categories: monthlyCategories,
      monthly_category_items: monthlyCategoryItems,
      recipes,
      recipe_ingredients: recipeIngredients,
      seasonal_profiles: seasonalProfiles,
      seasonal_profile_items: seasonalProfileItems,
    },
    server_time: new Date().toISOString(),
  })
}

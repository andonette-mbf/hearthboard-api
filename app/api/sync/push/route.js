import { prisma } from '@/lib/prisma'
import { authenticate, unauthorized } from '@/lib/auth'
import { NextResponse } from 'next/server'

// Table name → Prisma model name mapping
const MODEL_MAP = {
  items: 'item',
  weekly_list: 'weeklyListEntry',
  monthly_categories: 'monthlyCategory',
  monthly_category_items: 'monthlyCategoryItem',
  recipes: 'recipe',
  recipe_ingredients: 'recipeIngredient',
  seasonal_profiles: 'seasonalProfile',
  seasonal_profile_items: 'seasonalProfileItem',
}

// Tables that have household_id directly
const HOUSEHOLD_TABLES = new Set([
  'items', 'weekly_list', 'monthly_categories', 'recipes', 'seasonal_profiles',
])

export async function POST(request) {
  const device = await authenticate(request)
  if (!device) return unauthorized()

  const { changes } = await request.json()
  if (!changes) {
    return NextResponse.json({ error: 'No changes provided' }, { status: 400 })
  }

  const results = {}

  for (const [table, rows] of Object.entries(changes)) {
    const model = MODEL_MAP[table]
    if (!model) continue

    results[table] = []

    for (const row of rows) {
      const { _action, _local_id, remote_id, ...data } = row

      // Inject household_id for top-level tables
      if (HOUSEHOLD_TABLES.has(table)) {
        data.household_id = device.household_id
      }

      // Convert SQLite booleans (0/1) to real booleans
      for (const [key, val] of Object.entries(data)) {
        if (key.startsWith('is_') && (val === 0 || val === 1)) {
          data[key] = val === 1
        }
      }

      if (_action === 'delete' && remote_id) {
        await prisma[model].delete({ where: { id: remote_id } }).catch(() => {})
        results[table].push({ _local_id, remote_id, _action: 'deleted' })
      } else if (remote_id) {
        // Update existing
        const updated = await prisma[model].update({
          where: { id: remote_id },
          data,
        })
        results[table].push({ _local_id, remote_id: updated.id, _action: 'updated' })
      } else {
        // Create new
        const created = await prisma[model].create({ data })
        results[table].push({ _local_id, remote_id: created.id, _action: 'created' })
      }
    }
  }

  return NextResponse.json({ ok: true, results, server_time: new Date().toISOString() })
}

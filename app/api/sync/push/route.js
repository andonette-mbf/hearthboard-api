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

// Fields to strip from incoming data (local-only or auto-managed)
const STRIP_FIELDS = new Set([
  'id', '_action', '_local_id', 'remote_id', 'updated_at',
])

// Fields that are DateTimes in Prisma
const DATETIME_FIELDS = new Set([
  'created_at', 'last_checked_at',
])

// FK fields that come as local integer IDs — skip them on create,
// they'll be resolved via the sync_id_map on the client side
const FK_FIELDS = new Set([
  'item_id', 'category_id', 'recipe_id', 'profile_id',
  'monthly_category_item_id',
])

function cleanData(table, data) {
  const cleaned = {}
  for (const [key, val] of Object.entries(data)) {
    if (STRIP_FIELDS.has(key)) continue

    // Convert SQLite booleans (0/1) to real booleans
    if (key.startsWith('is_') && (val === 0 || val === 1)) {
      cleaned[key] = val === 1
      continue
    }

    // Convert datetime strings to Date objects
    if (DATETIME_FIELDS.has(key)) {
      if (val) {
        cleaned[key] = new Date(val)
      }
      continue
    }

    // Skip FK integer IDs from SQLite — these don't map to remote UUIDs
    if (FK_FIELDS.has(key)) {
      // Only pass through if it looks like a UUID (from a previous sync)
      if (typeof val === 'string' && val.includes('-')) {
        cleaned[key] = val
      }
      // Otherwise skip — local integer IDs are meaningless on the server
      continue
    }

    cleaned[key] = val
  }
  return cleaned
}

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
      const { _action, _local_id, remote_id } = row

      try {
        const data = cleanData(table, row)

        // Inject household_id for top-level tables
        if (HOUSEHOLD_TABLES.has(table)) {
          data.household_id = device.household_id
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
      } catch (err) {
        console.error(`Push error for ${table} row ${_local_id}:`, err.message)
        results[table].push({ _local_id, remote_id: remote_id || null, _action: 'error', error: err.message })
      }
    }
  }

  return NextResponse.json({ ok: true, results, server_time: new Date().toISOString() })
}

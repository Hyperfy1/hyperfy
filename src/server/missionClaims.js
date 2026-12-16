import { claimMissionReward, MISSIONS } from '../core/progression.js'

const CLAIM_SNAPSHOT_FIELDS = ['missionProgress', 'xp', 'tier', 'unlockedCosmetics']
const MAX_CLAIM_ATTEMPTS = 10

function parseObject(value) {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function parseArray(value) {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function claimMissionForUser(db, userId, missionId, date = new Date()) {
  const mission = MISSIONS.find(item => item.id === missionId)
  if (!mission) return { success: false, reason: 'Mission not found' }

  for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS; attempt++) {
    const user = await db('users').where('id', userId).first()
    if (!user) return { success: false, reason: 'User not found' }

    const result = claimMissionReward(
      {
        xp: user.xp || 0,
        tier: user.tier,
        unlockedCosmetics: parseArray(user.unlockedCosmetics),
        missionProgress: parseObject(user.missionProgress),
      },
      missionId,
      date
    )
    if (!result.success) return result

    const updates = {
      xp: result.progression.xp,
      tier: result.progression.tier,
      unlockedCosmetics: JSON.stringify(result.progression.unlockedCosmetics),
      missionProgress: JSON.stringify(result.progression.missionProgress),
    }

    let update = db('users').where('id', userId)
    for (const field of CLAIM_SNAPSHOT_FIELDS) {
      const value = user[field]
      update = value == null ? update.whereNull(field) : update.where(field, value)
    }
    const affected = await update.update(updates)
    if (Array.isArray(affected) ? affected.length === 0 : affected === 0) continue

    Object.assign(user, updates)
    return { success: true, mission, user }
  }

  throw new Error(`Could not claim mission ${missionId} for user ${userId} after concurrent updates`)
}

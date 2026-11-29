import assert from 'node:assert/strict'
import { loadEnv } from 'vite'

const env = loadEnv('development', process.cwd(), 'VITE_')
const baseUrl = env.VITE_SUPABASE_URL?.replace(/\/$/, '')
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!baseUrl || !key) throw new Error('Thiếu cấu hình Supabase trong .env.local')

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      ...options.headers,
    },
    signal: AbortSignal.timeout(15_000),
  })
  const text = await response.text()
  let body
  try { body = JSON.parse(text) } catch { body = null }
  return { status: response.status, body }
}

function checkDenied(label, result) {
  assert.ok([401, 403].includes(result.status) && result.body?.code === '42501',
    `${label}: expected permission denied (42501), got HTTP ${result.status} / ${result.body?.code ?? 'unknown'}`)
  console.log(`${label}: blocked`)
}

const settings = await request('survey_settings?select=id,is_open,closed_message,updated_at&id=eq.1')
assert.equal(settings.status, 200, `Settings GET: HTTP ${settings.status} / ${settings.body?.code ?? 'unknown'}`)
assert.equal(settings.body?.length, 1, 'Expected exactly one settings row')
console.log(`Survey settings: readable, ${settings.body[0].is_open ? 'open' : 'closed'}`)

checkDenied('Student answers GET', await request('student_surveys?select=id&limit=1'))
checkDenied('Admin membership GET', await request('admin_users?select=user_id&limit=1'))
checkDenied('Settings PATCH', await request('survey_settings?id=eq.0', {
  method: 'PATCH', body: JSON.stringify({ is_open: settings.body[0].is_open }),
}))
checkDenied('Student answers DELETE', await request('student_surveys?id=eq.00000000-0000-0000-0000-000000000000', {
  method: 'DELETE',
}))

if (!settings.body[0].is_open) {
  // 11 phút vi phạm CHECK; ngay cả khi RLS sai, yêu cầu này vẫn không tạo hàng.
  checkDenied('Survey INSERT while closed', await request('student_surveys', {
    method: 'POST',
    body: JSON.stringify({
      nickname: 'RLS check', daily_study_minutes: 11, math_score: 5,
      available_days: ['thu-2'], schedule_undecided: false, schema_version: 1,
    }),
  }))
} else {
  console.log('Survey INSERT while closed: skipped because survey is open')
}

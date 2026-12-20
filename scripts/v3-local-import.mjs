import { spawn } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

const root = fileURLToPath(new URL('../', import.meta.url))
const local = join(root, '.local-k12', 'supabase-v3-content-test')
const envText = await readFile(join(local, 'local-env.txt'), 'utf8')
const env = Object.fromEntries(envText.split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line)).map((line) => {
  const at = line.indexOf('=')
  return [line.slice(0, at), line.slice(at + 1).replace(/^"|"$/g, '')]
}))
const users = JSON.parse(await readFile(join(local, 'local-test-users.json'), 'utf8'))
const api = env.API_URL
if (process.env.K12_LOCAL_CONTENT_TEST !== '1' || new URL(api).hostname !== '127.0.0.1' ||
  new URL(api).port !== '55321' || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) {
  throw new Error('Chỉ nhập học liệu vào Supabase Local V3 trên cổng 55321.')
}
const service = createClient(api, env.SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const count = async (table) => {
  const { count: value, error } = await service.from(table).select('*', { count: 'exact', head: true })
  if (error) throw new Error(`Không đếm được ${table} trên Local.`)
  return value
}
const existingPackages = await count('learning_draft_packages')
if (existingPackages !== 0 && existingPackages !== 15) {
  throw new Error('Local có số gói nhập chưa đủ. Kiểm tra bản nháp dở trước khi chạy lại.')
}
const files = (await readdir(join(root, 'content', 'drafts')))
  .filter((name) => name.endsWith('.json') && !['a3-can-bac-hai-01.json', 'assessment-blueprints-01.json'].includes(name))
  .sort()
if (files.length !== 15) throw new Error('Danh sách học liệu local không đúng 15 gói dùng được.')

const site = 'http://127.0.0.1:5175'
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5175', '--strictPort'], {
  cwd: root, windowsHide: true, stdio: 'ignore',
  env: { ...process.env, VITE_SUPABASE_URL: api, VITE_SUPABASE_PUBLISHABLE_KEY: env.ANON_KEY },
})
let browser
try {
  let ready = false
  for (let i = 0; i < 120; i++) {
    if (vite.exitCode !== null) throw new Error('Website local không khởi động được.')
    try { if ((await fetch(site, { signal: AbortSignal.timeout(500) })).ok) { ready = true; break } }
    catch { /* starting */ }
    await delay(250)
  }
  if (!ready) throw new Error('Website local khởi động quá thời gian.')
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } })
  page.setDefaultTimeout(60_000)
  await page.goto(`${site}/admin/content`)
  await page.getByLabel('Email').fill(users.admin.email)
  await page.getByLabel('Mật khẩu').fill(users.admin.password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('heading', { name: 'Biên soạn và giao bài' }).waitFor()
  await page.getByRole('tab', { name: 'Nhập JSON' }).click()
  for (const name of existingPackages === 15 ? [] : files) {
    const draft = JSON.parse(await readFile(join(root, 'content', 'drafts', name), 'utf8'))
    await page.getByLabel('File JSON (tối đa 1 MB)').setInputFiles(join(root, 'content', 'drafts', name))
    await page.getByRole('heading', { name: `Xem trước: ${draft.title}` }).waitFor()
    const save = page.getByRole('button', { name: 'Lưu các mục mới dưới dạng nháp' })
    if (!await save.isEnabled()) throw new Error(`Gói ${draft.id} bị chặn do trùng nội dung trên Local.`)
    await save.click()
    await page.getByRole('status').filter({ hasText: 'Đã lưu' }).waitFor({ timeout: 90_000 })
    console.log(`Đã nhập draft Local: ${draft.id}`)
  }
  const expected = { learning_draft_packages: 15, learning_topics: 10, learning_lessons: 15,
    learning_flashcards: 90, learning_questions: 138, learning_question_keys: 138,
    learning_exercises: 40, learning_exercise_keys: 40, learning_quizzes: 15, learning_quiz_items: 138 }
  for (const [table, wanted] of Object.entries(expected)) {
    const actual = await count(table)
    if (actual !== wanted) throw new Error(`Số lượng ${table} trên Local là ${actual}, cần ${wanted}.`)
  }
  for (const table of ['learning_topics', 'learning_lessons', 'learning_flashcards', 'learning_questions',
    'learning_exercises', 'learning_quizzes', 'learning_draft_packages']) {
    const { count: published, error } = await service.from(table).select('id', { count: 'exact', head: true }).eq('status', 'published')
    if (error || published !== 0) throw new Error(`${table} có nội dung xuất bản ngoài dự kiến trên Local.`)
  }
  console.log('Local có đúng 15 gói, 10 chuyên đề, 15 bài, 90 thẻ, 138 câu, 40 tự luận; tất cả còn draft.')
} finally {
  if (browser) await browser.close()
  vite.kill('SIGKILL')
}

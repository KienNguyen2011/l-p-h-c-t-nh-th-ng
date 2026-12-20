import { spawn } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

const root = fileURLToPath(new URL('../', import.meta.url))
const local = join(root, '.local-k12', 'supabase-v3-content-test')
const env = Object.fromEntries((await readFile(join(local, 'local-env.txt'), 'utf8')).split(/\r?\n/)
  .filter((line) => /^[A-Z_]+=/.test(line)).map((line) => {
    const at = line.indexOf('=')
    return [line.slice(0, at), line.slice(at + 1).replace(/^"|"$/g, '')]
  }))
const users = JSON.parse(await readFile(join(local, 'local-test-users.json'), 'utf8'))
const api = env.API_URL
if (process.env.K12_LOCAL_CONTENT_TEST !== '1' || new URL(api).hostname !== '127.0.0.1' ||
  new URL(api).port !== '55321' || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) {
  throw new Error('Chỉ kiểm thử với Supabase Local V3 trên cổng 55321.')
}
const service = createClient(api, env.SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const { count: draftCount } = await service.from('learning_draft_packages')
  .select('*', { count: 'exact', head: true }).eq('status', 'draft')
if (draftCount !== 15) throw new Error('Cần đủ 15 gói draft Local trước khi kiểm thử học sinh.')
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
  const shots = join(local, 'screenshots')
  await mkdir(shots, { recursive: true })
  const student = await browser.newPage({ viewport: { width: 1365, height: 900 } })
  student.setDefaultTimeout(30_000)
  await student.goto(`${site}/student/login`)
  await student.getByLabel('Tên đăng nhập').fill(users.students[0].username)
  await student.getByLabel('Mật khẩu').fill(users.students[0].password)
  await student.getByRole('button', { name: 'Đăng nhập' }).click()
  await student.getByRole('heading', { name: /Chào Học sinh giả/ }).waitFor()
  await student.goto(`${site}/student/learning`)
  await student.getByRole('heading', { name: 'Chưa có bài được duyệt' }).waitFor()
  await student.screenshot({ path: join(shots, 'draft-hidden-desktop.png'), fullPage: true })
  console.log('Học sinh giả không thấy 15 gói draft trên website Local.')

  const admin = await browser.newPage({ viewport: { width: 1365, height: 900 } })
  admin.setDefaultTimeout(30_000)
  await admin.goto(`${site}/admin/content`)
  await admin.getByLabel('Email').fill(users.admin.email)
  await admin.getByLabel('Mật khẩu').fill(users.admin.password)
  await admin.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await admin.getByRole('heading', { name: 'Biên soạn và giao bài' }).waitFor()
  await admin.getByRole('tab', { name: 'Nhập JSON' }).click()
  await admin.getByRole('button', { name: /a4-rut-gon-can-thuc-01/ }).click()
  await admin.getByRole('heading', { name: 'Xem trước: Rút gọn căn thức mà không quên điều kiện' }).waitFor()
  await admin.getByRole('checkbox', { name: /Tôi đã đọc và kiểm tra lại/ }).check()
  await admin.getByRole('button', { name: 'Duyệt và xuất bản trọn gói' }).click()
  await admin.getByRole('status').filter({ hasText: 'Đã duyệt và xuất bản trọn gói' }).waitFor()
  console.log('Chỉ trên Local: mô phỏng duyệt một gói A4 để trải nghiệm học sinh.')

  await student.reload()
  await student.getByRole('heading', { name: 'Học từng chút một, em nhé' }).waitFor()
  await student.getByRole('button', { name: /Rút gọn căn thức mà không quên điều kiện/ }).first().click()
  await student.getByRole('button', { name: 'Bắt đầu học' }).click()
  await student.getByRole('button', { name: 'Đánh dấu đã học' }).click()
  await student.screenshot({ path: join(shots, 'lesson-a4-desktop.png'), fullPage: true })
  await student.setViewportSize({ width: 390, height: 844 })
  await student.screenshot({ path: join(shots, 'lesson-a4-mobile.png'), fullPage: true })
  const overflow = await student.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  if (overflow) throw new Error('Bài học A4 tràn ngang trên màn 390px.')
  await student.getByRole('tab', { name: 'Flashcard' }).click()
  await student.locator('.learning-card').click()
  await student.getByRole('button', { name: 'Cần ôn', exact: true }).click()
  await student.getByRole('tab', { name: 'Bài tập' }).click()
  await student.getByRole('button', { name: /Rút gọn và điều kiện/ }).click()
  await student.getByLabel('Bài làm của em').fill('Em xét x≥0, x≠9 rồi rút gọn P=3.')
  await student.getByRole('button', { name: 'Nộp bài và xem lời giải tham khảo' }).click()
  await student.getByText('Lời giải tham khảo:', { exact: true }).waitFor()
  await student.getByRole('tab', { name: 'Trắc nghiệm' }).click()
  await student.getByRole('button', { name: /Rút gọn căn thức mà không quên điều kiện/ }).last().click()
  const preAnswer = await student.locator('.learning-question-result').count()
  if (preAnswer) throw new Error('Đáp án trắc nghiệm hiện trước khi nộp.')
  await student.getByRole('button', { name: 'Nộp bài và xem lời giải', exact: true }).click()
  await student.locator('.learning-score').waitFor()
  await student.screenshot({ path: join(shots, 'quiz-a4-mobile-after-submit.png'), fullPage: true })
  await student.goto(`${site}/student/progress`)
  await student.getByRole('heading', { name: 'Nhìn lại chặng đường' }).waitFor()
  await student.screenshot({ path: join(shots, 'progress-mobile.png'), fullPage: true })
  console.log('Local: bài giảng, tiến độ, flashcard, tự luận, trắc nghiệm, chấm điểm và lời giải sau nộp đã mở qua Chrome ở 390px.')
} finally {
  if (browser) await browser.close()
  vite.kill('SIGKILL')
}

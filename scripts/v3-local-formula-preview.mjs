import { spawn } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = fileURLToPath(new URL('../', import.meta.url))
const local = join(root, '.local-k12', 'supabase-v3-content-test')
const env = Object.fromEntries((await readFile(join(local, 'local-env.txt'), 'utf8'))
  .split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line)).map((line) => {
    const at = line.indexOf('=')
    return [line.slice(0, at), line.slice(at + 1).replace(/^"|"$/g, '')]
  }))
const users = JSON.parse(await readFile(join(local, 'local-test-users.json'), 'utf8'))
const api = env.API_URL
if (process.env.K12_LOCAL_CONTENT_TEST !== '1' || !api || new URL(api).hostname !== '127.0.0.1' ||
  new URL(api).port !== '55321' || !env.ANON_KEY) {
  throw new Error('Chỉ xem trước trên Supabase Local V3 ở cổng 55321.')
}

const site = 'http://127.0.0.1:5175'
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1',
  '--port', '5175', '--strictPort'], {
  cwd: root, windowsHide: true, stdio: 'ignore',
  env: { ...process.env, VITE_SUPABASE_URL: api, VITE_SUPABASE_PUBLISHABLE_KEY: env.ANON_KEY },
})
let browser
try {
  let ready = false
  for (let i = 0; i < 120; i++) {
    if (vite.exitCode !== null) throw new Error('Website Local không khởi động được.')
    try { if ((await fetch(site, { signal: AbortSignal.timeout(500) })).ok) { ready = true; break } }
    catch { /* starting */ }
    await delay(250)
  }
  if (!ready) throw new Error('Website Local khởi động quá thời gian.')
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(30_000)
  await page.goto(`${site}/admin/content`)
  await page.getByLabel('Email').fill(users.admin.email)
  await page.getByLabel('Mật khẩu').fill(users.admin.password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByRole('heading', { name: 'Biên soạn và giao bài' }).waitFor()
  await page.getByRole('tab', { name: 'Nhập JSON' }).click()
  await page.getByLabel('File JSON (tối đa 1 MB)').setInputFiles(
    join(root, 'content', 'drafts', 'a4-rut-gon-can-thuc-01.json'))
  await page.getByRole('heading', { name: 'Xem trước: Rút gọn căn thức mà không quên điều kiện' }).waitFor()
  const formulas = await page.locator('.admin-learning-preview .student-lesson-body .katex').count()
  const errors = await page.locator('.admin-learning-preview .student-lesson-body .k12-math-error').count()
  if (formulas < 2 || errors !== 0) throw new Error('Bài A4 chưa hiển thị công thức KaTeX hợp lệ.')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  if (overflow) throw new Error('Bản xem trước A4 tràn ngang trên màn 390px.')
  const shots = join(local, 'screenshots')
  await mkdir(shots, { recursive: true })
  await page.locator('.admin-learning-preview .student-lesson-body').screenshot({
    path: join(shots, 'formula-a4-mobile-preview.png'),
  })
  await page.getByLabel('File JSON (tối đa 1 MB)').setInputFiles(
    join(root, 'content', 'drafts', 'a5-do-thi-y-ax2-01.json'))
  await page.getByRole('heading', { name: 'Xem trước: Đọc đồ thị hàm số y=ax²' }).waitFor()
  const chart = page.locator('.admin-learning-preview .k12-math-figure svg')
  await chart.waitFor()
  if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) {
    throw new Error('Hình đồ thị A5 tràn ngang trên màn 390px.')
  }
  await page.locator('.admin-learning-preview .k12-math-figure').screenshot({
    path: join(shots, 'parabola-a5-mobile-preview.png'),
  })
  console.log(`Chrome 390px: A4 có ${formulas} công thức KaTeX hợp lệ; hình đồ thị A5 hiển thị, không tràn ngang. Không ghi database.`)
} finally {
  if (browser) await browser.close()
  vite.kill('SIGKILL')
}

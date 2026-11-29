import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer, loadEnv } from 'vite'
import { chromium, expect } from '@playwright/test'

if (!process.argv.includes('--run-live-k12')) {
  throw new Error('Chỉ chạy có chủ đích: npm run test:live-student -- --run-live-k12')
}

const projectUrl = 'https://aefwauddlaywblmnthhg.supabase.co'
const env = loadEnv('development', process.cwd(), 'VITE_')
if (env.VITE_SUPABASE_URL?.replace(/\/$/, '') !== projectUrl || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error('Cấu hình Supabase không khớp project K12 đã xác minh.')
}

const settingsResponse = await fetch(`${projectUrl}/rest/v1/survey_settings?select=is_open&id=eq.1`, {
  headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY },
  signal: AbortSignal.timeout(15_000),
})
if (!settingsResponse.ok || !(await settingsResponse.json())[0]?.is_open) {
  throw new Error('Khảo sát K12 đang đóng hoặc chưa đọc được cấu hình. Chưa tạo bản ghi thử.')
}

const cases = [
  { nickname: 'TEST_K12_01', minutes: 10, score: 3.5, days: [2, 4], topic: 'Phương trình' },
  { nickname: 'TEST_K12_02', minutes: 15, score: 7, days: [3, 5], topic: 'Đường tròn' },
  { nickname: 'TEST_K12_03', minutes: 20, score: 9.5, days: [6, 7], topic: 'Hệ phương trình' },
]

const outputDir = '.local-k12'
const manifest = { project: 'K12', projectUrl, createdAt: new Date().toISOString(), records: [] }
await mkdir(outputDir, { recursive: true })
const existingManifest = await readFile(`${outputDir}/live-k12-records.json`, 'utf8').catch((error) => {
  if (error.code === 'ENOENT') return null
  throw error
})
if (existingManifest !== null) throw new Error('Đã có manifest khảo sát thử. Dọn các UUID trong file cũ trước khi chạy lại.')

async function saveManifest() {
  await writeFile(`${outputDir}/live-k12-records.json`, JSON.stringify(manifest, null, 2), 'utf8')
  const terms = manifest.records.map((record) => `(id = '${record.id}'::uuid and nickname = '${record.nickname}')`)
  const where = terms.join('\n   or ')
  const verify = terms.length
    ? `-- Chỉ đọc các UUID thử nghiệm do tests/live-student.mjs ghi lại trên project K12.\nselect id, nickname, daily_study_minutes, math_score, available_days, weak_math_topics,\n       additional_note, recruitment_statement\nfrom public.student_surveys\nwhere ${where}\norder by nickname;\n`
    : '-- Chưa có bản ghi thử nào để xác minh.\n'
  await writeFile(`${outputDir}/verify-tests-k12.sql`, verify, 'utf8')
  const sql = terms.length
    ? `-- Chỉ xóa các UUID được ghi lại bởi tests/live-student.mjs trên project K12.\n-- Kiểm tra tên/ID trước khi chạy.\nbegin;\ndelete from public.student_surveys\nwhere ${where}\nreturning id, nickname;\ncommit;\n`
    : '-- Chưa có bản ghi thử nào.\n'
  await writeFile(`${outputDir}/cleanup-tests-k12.sql`, sql, 'utf8')
}
await saveManifest()

const server = await createServer({ server: { host: '127.0.0.1', port: 5175, strictPort: true } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', headless: true })

  for (const [index, item] of cases.entries()) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const next = page.locator('.screen-nav .primary-button')
    try {
      await page.goto('http://127.0.0.1:5175/', { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.hero-copy h1')).toBeVisible()
      for (let step = 0; step < 3; step++) await next.click()
      await page.getByRole('button', { name: new RegExp(`${item.minutes} phút/ngày`) }).click()
      await next.click()
      await page.getByPlaceholder('Nhập tên hoặc nickname của em...').fill(item.nickname)
      await next.click()
      const slider = page.locator('#math-score')
      await slider.focus()
      await slider.press('Home')
      for (let half = 0; half < item.score * 2; half++) await slider.press('ArrowRight')
      await expect(page.locator('.score-number')).toHaveText(String(item.score))
      await next.click()
      for (const day of item.days) await page.getByRole('button', { name: new RegExp(`Tối thứ ${day}`) }).click()
      await next.click()
      await page.getByRole('button', { name: item.topic, exact: true }).click()
      await next.click()
      await page.getByRole('button', { name: 'Em hay quên công thức' }).click()
      await next.click()
      await page.locator('#additional-note').fill(`Kiểm thử có kiểm soát ${item.nickname}.`)
      await next.click()
      await page.locator('#challenge-answer').fill(`Em là ${item.nickname}, câu trả lời này chỉ dùng để kiểm thử.`)
      await next.click()
      await expect(page.locator('.review-card')).toHaveCount(8)

      const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('tinh_thuong_k12_survey_draft_v1') || 'null'))
      const id = draft?.survey?.id
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Không tìm được UUID bản nháp')
      manifest.records.push({ id, nickname: item.nickname, status: 'draft' })
      await saveManifest()

      if (index === 0) {
        await page.route('**/rest/v1/student_surveys**', (route) => route.abort('internetdisconnected'))
        await next.click()
        await expect(page.getByRole('alert')).toContainText('Chưa gửi được khảo sát')
        const preserved = await page.evaluate(() => localStorage.getItem('tinh_thuong_k12_survey_draft_v1'))
        if (!preserved?.includes(id)) throw new Error('Bản nháp mất sau lỗi kết nối')
        await page.unroute('**/rest/v1/student_surveys**')
      }

      const submissions = []
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url().includes('/rest/v1/student_surveys')) submissions.push(request.url())
      })
      const saved = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/rest/v1/student_surveys'))
      await page.evaluate(() => {
        const button = document.querySelector('.screen-nav .primary-button')
        if (!button) throw new Error('Nút gửi không tồn tại')
        button.click()
        button.click()
      })
      const response = await saved
      if (response.status() !== 201) throw new Error(`${item.nickname}: Supabase trả HTTP ${response.status()}`)
      await expect(page.locator('.complete-page h1')).toContainText(item.nickname)
      if (submissions.length !== 1) throw new Error(`${item.nickname}: có ${submissions.length} yêu cầu gửi`)
      const submitted = await page.evaluate(() => ({
        survey: JSON.parse(localStorage.getItem('tinh_thuong_k12_survey_submitted_v2') || 'null'),
        draft: localStorage.getItem('tinh_thuong_k12_survey_draft_v1'),
      }))
      if (submitted.survey?.id !== id || submitted.draft !== null) throw new Error('Dấu xác nhận hoặc bản nháp sau gửi không đúng')
      manifest.records[index].status = 'confirmed'
      await saveManifest()
      await page.screenshot({ path: `${outputDir}/${item.nickname}.png`, fullPage: true })
      console.log(`${item.nickname}: Supabase xác nhận, UUID đã lưu vào manifest`)
    } finally {
      await context.close()
    }
  }
  console.log('Đã tạo 3 bản ghi thử. Đóng khảo sát và chạy .local-k12/cleanup-tests-k12.sql sau khi kiểm tra Dashboard.')
} finally {
  await browser?.close()
  await server.close()
}

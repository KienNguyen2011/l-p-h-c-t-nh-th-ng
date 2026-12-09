import { expect, test } from '@playwright/test'

const next = (page: import('@playwright/test').Page) => page.locator('.screen-nav .primary-button')

async function mockSurveyApi(page: import('@playwright/test').Page, options: { open?: boolean; failInsert?: boolean; delayInsertMs?: number } = {}) {
  const state = { open: options.open ?? true, failInsert: options.failInsert ?? false, duplicate: false, delayInsertMs: options.delayInsertMs ?? 0, insertAttempts: 0, lastPayload: null as Record<string, unknown> | null }
  await page.route('**/mock-supabase/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
    if (path.endsWith('/rest/v1/survey_settings') && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 1, is_open: state.open, closed_message: 'Anh chưa mở nhận khảo sát hoặc đợt khảo sát hiện tại đã kết thúc. Các em quay lại sau nhé! ❤️', updated_at: '2026-11-29T00:00:00Z' }) })
    }
    if (path.endsWith('/rest/v1/student_surveys') && request.method() === 'POST') {
      state.insertAttempts++
      state.lastPayload = request.postDataJSON() as Record<string, unknown>
      if (state.delayInsertMs) await new Promise((resolve) => setTimeout(resolve, state.delayInsertMs))
      if (state.duplicate) return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: '23505', message: 'duplicate key value' }) })
      return route.fulfill(state.failInsert || !state.open
        ? { status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'RLS rejected insert' }) }
        : { status: 201, body: '' })
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  return state
}

test('toàn bộ khảo sát, kiểm tra dữ liệu và lưu trên thiết bị', async ({ page }) => {
  const api = await mockSurveyApi(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const errors: string[] = []
  const externalRequests: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('request', (request) => { if (!request.url().startsWith('http://127.0.0.1:5174/')) externalRequests.push(request.url()) })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Chào mừng các em/ })).toBeVisible()
  await expect(page.getByText('HÀNH TRÌNH TOÁN HỌC CÙNG ANH')).toHaveCount(0)
  await expect(page.getByText('Toán lớp 9', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Dự kiến sau Tết')).toHaveCount(0)
  await expect(page.getByText('Học cùng nhau')).toHaveCount(0)
  await next(page).click()
  await expect(page.getByRole('heading', { name: 'Chiếc web này có gì đặc biệt? 🤔' })).toBeVisible()
  await next(page).click()
  await expect(page.getByRole('heading', { name: 'Giới thiệu một chút về bản thân anh 😎' })).toBeVisible()
  await expect(page.getByText('Chỗ dành cho ảnh của anh')).toHaveCount(0)
  await expect(page.locator('.teacher-quote strong')).toHaveCount(0)
  await expect(page.locator('.teacher-quote')).toContainText('anh dạy qua 2 khóa trước là k10 và k11')
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/teacher-390.png', fullPage: true })
  await next(page).click()

  await next(page).click()
  await expect(page.getByRole('alert')).toContainText('chọn một mốc thời gian')
  for (const minutes of [10, 15, 20]) {
    await page.getByRole('button', { name: new RegExp(`${minutes} phút/ngày`) }).click()
    await expect(page.getByRole('button', { name: new RegExp(`${minutes} phút/ngày`) })).toHaveAttribute('aria-pressed', 'true')
  }
  await page.getByRole('button', { name: /10 phút\/ngày/ }).click()
  await next(page).click()

  await next(page).click()
  await expect(page.getByRole('alert')).toContainText('Em nhập nickname trước nhé.')
  await expect(page.getByText('Cho anh biết nên gọi em là gì nhé =)))')).toHaveCount(0)
  await expect(page.getByText('Chỉ cần tên hoặc nickname thôi em nhé.')).toHaveCount(0)
  await page.getByPlaceholder('Nhập tên hoặc nickname của em...').fill('  Minh  ')
  await page.reload()
  await expect(page.getByPlaceholder('Nhập tên hoặc nickname của em...')).toHaveValue('  Minh  ')
  await page.getByRole('button', { name: /Quay lại/ }).click()
  await expect(page.getByRole('button', { name: /10 phút\/ngày/ })).toHaveAttribute('aria-pressed', 'true')
  await next(page).click()
  await next(page).click()

  await next(page).click()
  await expect(page.getByRole('alert')).toContainText('kéo thanh điểm')
  const score = page.getByRole('slider', { name: 'Điểm tự đánh giá môn Toán' })
  await score.focus()
  await score.press('Home')
  const feedback = [
    'Không sao em nhé vẫn cíu tốt 🥹',
    'Trên trung bình là vẫn oke rồi em.',
    'Có nền tảng đấy, bổ trợ tí là oke.',
    'Khá oke đấy em.',
    'Con tướng này mạnh v :))',
    'Cá thể vượt trội ???? Em được phép tốt nghiệp sớm =)))',
  ]
  for (let half = 0; half <= 20; half++) {
    const value = half / 2
    await expect(page.locator('.score-number')).toHaveText(String(value))
    const index = value <= 4.5 ? 0 : value <= 5.5 ? 1 : value <= 6.5 ? 2 : value <= 7.5 ? 3 : value <= 8.5 ? 4 : 5
    await expect(page.locator('.feedback-box')).toContainText(feedback[index])
    if (half < 20) await score.press('ArrowRight')
  }
  await next(page).click()

  await page.getByRole('button', { name: /Tối thứ 2/ }).click()
  await page.getByRole('button', { name: /Tối thứ 3/ }).click()
  await expect(page.getByText('Đã chọn 2 buổi')).toBeVisible()
  await page.getByRole('button', { name: 'Em chưa sắp xếp được lịch học.' }).click()
  await expect(page.getByRole('button', { name: /Tối thứ 2/ })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('textbox', { name: 'Thời gian nào hợp với em hơn?' }).fill('Chiều thứ 7')
  await page.getByRole('button', { name: /Tối thứ 4/ }).click()
  await expect(page.getByRole('button', { name: 'Em chưa sắp xếp được lịch học.' })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Em chưa sắp xếp được lịch học.' }).click()
  await next(page).click()

  await page.getByRole('button', { name: 'Phương trình', exact: true }).click()
  await page.getByRole('button', { name: 'Đường tròn', exact: true }).click()
  await page.getByRole('button', { name: 'Khác', exact: true }).click()
  await page.getByRole('textbox', { name: 'Em muốn bổ sung phần nào?' }).fill('Bài toán chuyển động')
  await next(page).click()

  await page.getByRole('button', { name: 'Em hay quên công thức' }).click()
  await page.getByRole('button', { name: 'Khác', exact: true }).click()
  await page.getByRole('textbox', { name: 'Em muốn chia sẻ thêm điều gì?' }).fill('Chưa quen học online')
  await next(page).click()
  await expect(page.getByText('Em không cần chia sẻ thông tin cá nhân nhạy cảm đâu nhé.')).toHaveCount(0)
  await next(page).click() // câu chia sẻ thêm có thể bỏ qua

  await expect(page.locator('.challenge-prompt')).toHaveText('Em hãy nói một câu chất và đẳng cấp với các đối thủ để thể hiện lý do anh nên mời em về đội =))')
  await expect(page.getByText('Đây là cơ hội để em thể hiện cá tính của mình đấy :)))')).toHaveCount(0)
  await expect(page.getByText('Câu nói của em')).toHaveCount(0)
  await expect(page.getByText('Không cần áp lực đâu em, câu này có thể bỏ qua.')).toHaveCount(0)
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/challenge-390.png', fullPage: true })
  await page.getByPlaceholder('Aura farming đi em').fill('Em sẽ giải từng bài một!')
  await expect(page.getByText('24 / 500 ký tự')).toBeVisible()
  await page.getByPlaceholder('Aura farming đi em').fill('')
  await next(page).click() // thử thách cuối có thể bỏ qua

  await expect(page.getByRole('heading', { name: 'Kiểm tra lại thông tin một chút nhé!' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/review-390.png', fullPage: true })
  await expect(page.locator('.review-card')).toHaveCount(8)
  await expect(page.locator('.review-card').first()).toContainText('10 phút/ngày')
  await expect(page.locator('.review-card').nth(3)).toContainText('Chiều thứ 7')
  await page.getByRole('button', { name: /Chỉnh sửa: Nickname/ }).click()
  await page.getByPlaceholder('Nhập tên hoặc nickname của em...').fill('Minh K12')
  await next(page).click()
  await expect(page.locator('.review-card').nth(1)).toContainText('Minh K12')
  await page.getByRole('button', { name: /Chỉnh sửa: Tại sao anh nên mời em về đội/ }).click()
  await page.getByPlaceholder('Aura farming đi em').fill('Em sẽ cố gắng hết mình!')
  await next(page).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra lại thông tin một chút nhé!' })).toBeVisible()
  await next(page).click()
  await expect(page.getByRole('heading', { name: /Tuyệt vời, Minh K12!/ })).toBeVisible()
  expect(await page.evaluate(() => ({ page: document.documentElement.scrollWidth <= window.innerWidth, shell: document.querySelector('.app-shell')?.scrollLeft ?? 0 }))).toEqual({ page: true, shell: 0 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/complete-390.png', fullPage: true })
  await expect(page.getByText('Câu trả lời của em đã được hệ thống xác nhận và lưu thành công.')).toBeVisible()
  expect(api.insertAttempts).toBe(1)
  expect(api.lastPayload?.nickname).toBe('Minh K12')
  expect(api.lastPayload?.daily_study_minutes).toBe(10)
  expect(api.lastPayload?.available_days).toEqual([])
  await page.reload()
  await expect(page.getByRole('heading', { name: /Tuyệt vời, Minh K12!/ })).toBeVisible()
  const stored = await page.evaluate(() => ({
    completed: JSON.parse(localStorage.getItem('tinh_thuong_k12_survey_submitted_v2') || 'null'),
    draft: localStorage.getItem('tinh_thuong_k12_survey_draft_v1'),
  }))
  expect(stored.completed.dailyStudyMinutes).toBe(10)
  expect(stored.completed.mathScore).toBe(10)
  expect(stored.completed.scheduleUndecided).toBe(true)
  expect(stored.completed.scheduleNote).toBe('Chiều thứ 7')
  expect(stored.completed.availableDays).toEqual([])
  expect(stored.completed.recruitmentStatement).toBe('Em sẽ cố gắng hết mình!')
  expect(stored.completed.schemaVersion).toBe(1)
  expect(stored.completed.physicsScore).toBeUndefined()
  expect(stored.draft).toBeNull()
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: 'Bắt đầu lại khảo sát' }).click()
  await expect(page.getByRole('heading', { name: /Tuyệt vời, Minh K12!/ })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Bắt đầu lại khảo sát' }).click()
  await expect(page.getByRole('heading', { name: /Chào mừng các em/ })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('tinh_thuong_k12_survey_submitted_v2'))).toBeNull()
  expect(errors).toEqual([])
  expect(externalRequests).toEqual([])
})

test('xử lý dữ liệu cũ hoặc hỏng và không đụng namespace khác', async ({ page }) => {
  await mockSurveyApi(page)
  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem('tinh_thuong_k12_survey_draft_v1', '{invalid json')
    localStorage.setItem('tinh_thuong_k12_survey_completed_v1', JSON.stringify({ schemaVersion: 0 }))
    localStorage.setItem('ta_dao_k11_survey_draft_v1', 'keep-me')
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: /Chào mừng các em/ })).toBeVisible()
  const state = await page.evaluate(() => ({
    completed: localStorage.getItem('tinh_thuong_k12_survey_completed_v1'),
    other: localStorage.getItem('ta_dao_k11_survey_draft_v1'),
  }))
  expect(state.completed).toBeNull()
  expect(state.other).toBe('keep-me')
})

test('khảo sát đóng chặn giao diện, gửi lỗi giữ bản nháp và retry đúng UUID', async ({ page }) => {
  const api = await mockSurveyApi(page, { open: false, failInsert: true, delayInsertMs: 700 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Khảo sát hiện đang đóng' })).toBeVisible()
  await expect(page.getByText('Anh chưa mở nhận khảo sát hoặc đợt khảo sát hiện tại đã kết thúc. Các em quay lại sau nhé! ❤️')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Chào mừng các em/ })).toHaveCount(0)
  expect(api.insertAttempts).toBe(0)

  api.open = true
  const id = 'd35145c4-4d2f-4515-8501-1d945ae5b364'
  await page.evaluate((surveyId) => {
    const now = new Date().toISOString()
    const survey = {
      id: surveyId, nickname: 'Hà', dailyStudyMinutes: 15, mathScore: 7.5,
      availableDays: ['thu-2'], scheduleUndecided: false, scheduleNote: '',
      weakMathTopics: [], otherMathTopic: '', learningDifficulties: [], otherDifficulty: '',
      additionalNote: '', recruitmentStatement: '', createdAt: now, updatedAt: now, schemaVersion: 1,
    }
    localStorage.setItem('tinh_thuong_k12_survey_draft_v1', JSON.stringify({ survey, step: 11, returnToReview: false }))
  }, id)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Kiểm tra lại thông tin một chút nhé!' })).toBeVisible()
  await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('.screen-nav .primary-button')
    if (!button) throw new Error('Nút gửi không tồn tại')
    button.click()
    button.click()
  })
  await expect(next(page)).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('Chưa gửi được khảo sát')
  await expect(page.getByRole('heading', { name: 'Kiểm tra lại thông tin một chút nhé!' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('tinh_thuong_k12_survey_draft_v1'))).toContain(id)
  expect(await page.evaluate(() => localStorage.getItem('tinh_thuong_k12_survey_submitted_v2'))).toBeNull()
  await page.context().setOffline(true)
  await next(page).click()
  await expect(page.getByRole('alert')).toContainText('mất kết nối Internet')
  expect(api.insertAttempts).toBe(1)
  await page.context().setOffline(false)
  api.failInsert = false
  api.duplicate = true
  await next(page).click()
  await expect(page.getByRole('alert')).toContainText('đã tồn tại trên hệ thống')
  expect(await page.evaluate(() => localStorage.getItem('tinh_thuong_k12_survey_draft_v1'))).toContain(id)
  api.duplicate = false
  await next(page).click()
  await expect(page.getByRole('heading', { name: /Tuyệt vời, Hà!/ })).toBeVisible()
  expect(api.insertAttempts).toBe(3)
  expect(api.lastPayload?.id).toBe(id)
})

test('dữ liệu hoàn thành giai đoạn 1 quay lại trang xem lại để gửi thật', async ({ page }) => {
  await mockSurveyApi(page)
  await page.goto('/')
  await page.evaluate(() => {
    const now = new Date().toISOString()
    localStorage.removeItem('tinh_thuong_k12_survey_draft_v1')
    localStorage.setItem('tinh_thuong_k12_survey_completed_v1', JSON.stringify({
      id: '660cfd44-7e6b-4bad-9d6f-e8212fc64a1d', nickname: 'Linh', dailyStudyMinutes: 20,
      mathScore: 8, availableDays: ['thu-3'], scheduleUndecided: false, scheduleNote: '',
      weakMathTopics: [], otherMathTopic: '', learningDifficulties: [], otherDifficulty: '',
      additionalNote: '', recruitmentStatement: '', createdAt: now, updatedAt: now, schemaVersion: 1,
    }))
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Kiểm tra lại thông tin một chút nhé!' })).toBeVisible()
  await expect(page.getByText('Câu trả lời của em đã được hệ thống xác nhận và lưu thành công.')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('tinh_thuong_k12_survey_draft_v1'))).toContain('Linh')
})

test('bố cục từ 320px đến desktop không tràn ngang', async ({ page }) => {
  await mockSurveyApi(page)
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Chào mừng các em/ })).toBeVisible()
    const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: window.innerWidth }))
    expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport)
    if (width === 320 || width === 1440) {
      await page.waitForTimeout(400) // chờ hiệu ứng xuất hiện trước khi chụp
      await page.screenshot({ path: `test-results/welcome-${width}.png`, fullPage: true })
    }
    if (width === 1440) {
      await next(page).click()
      await next(page).click()
      await expect(page.getByRole('heading', { name: 'Giới thiệu một chút về bản thân anh 😎' })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await page.waitForTimeout(400)
      await page.screenshot({ path: 'test-results/teacher-1440.png', fullPage: true })
    }
  }
})

import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'

test('admin đăng nhập, xem khảo sát, đổi trạng thái và xuất CSV', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const userId = '7de612ca-3fa9-40da-a12b-840bc60e9ee6'
  const user = {
    id: userId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.com',
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
    created_at: '2026-11-29T00:00:00Z', updated_at: '2026-11-29T00:00:00Z',
  }
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const session = { access_token: `${header}.${payload}.signature`, refresh_token: 'mock-refresh-token', token_type: 'bearer', expires_in: 3600, user }
  const settings = { id: 1, is_open: false, closed_message: 'Khảo sát đang đóng.', updated_at: '2026-11-29T00:00:00Z' }
  const survey = {
    id: '44a309fb-d066-4446-93b6-65c832bc1531', nickname: 'TEST_K12_01', daily_study_minutes: 10,
    math_score: 3.5, available_days: ['thu-2', 'thu-4'], schedule_undecided: false, schedule_note: '',
    weak_math_topics: ['Phương trình', 'Căn bậc hai'], other_math_topic: '', learning_difficulties: ['Em hay quên công thức'],
    other_difficulty: '', additional_note: 'Mong được học vui.', recruitment_statement: '=1+1',
    created_at: '2026-11-29T01:00:00Z', updated_at: '2026-11-29T01:00:00Z', schema_version: 1,
  }
  const surveys = [
    survey,
    { ...survey, id: '3f4bbf2d-04e2-44d5-9dcf-a8753eaf694e', nickname: 'TEST_K12_02', daily_study_minutes: 15, math_score: 7.5, available_days: ['thu-3'], weak_math_topics: ['Phương trình', 'Đường tròn'], additional_note: '<img src=x onerror=alert(1)>', recruitment_statement: '' },
    { ...survey, id: '492ea578-a2be-43ca-afca-3d303e357fb5', nickname: 'TEST_K12_03', daily_study_minutes: 20, math_score: 9, available_days: [], schedule_undecided: true, schedule_note: 'Chủ nhật', weak_math_topics: ['Đường tròn'], additional_note: '', recruitment_statement: '' },
  ]
  let savedSettings: Record<string, unknown> | null = null
  await page.route('**/mock-supabase/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/auth/v1/token') && request.method() === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) })
    if (path.endsWith('/auth/v1/user') && request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) })
    if (path.endsWith('/auth/v1/logout') && request.method() === 'POST') return route.fulfill({ status: 204, body: '' })
    if (path.endsWith('/rest/v1/admin_users') && request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_id: userId }) })
    if (path.endsWith('/rest/v1/survey_settings') && request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) })
    if (path.endsWith('/rest/v1/survey_settings') && request.method() === 'PATCH') {
      savedSettings = request.postDataJSON() as Record<string, unknown>
      Object.assign(settings, savedSettings)
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) })
    }
    if (path.endsWith('/rest/v1/student_surveys') && request.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-2/3' }, body: JSON.stringify(surveys) })
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })

  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Đăng nhập quản trị' })).toBeVisible()
  await page.getByLabel('Email').fill('admin@example.com')
  await page.getByLabel('Mật khẩu').fill('secret-for-mock-test')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/admin-390.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: 'test-results/admin-1440.png', fullPage: true })
  await expect(page.locator('.admin-summary-card').first()).toContainText('3')
  await expect(page.locator('.admin-survey-card')).toHaveCount(3)
  await expect(page.locator('.admin-chart-card').nth(1)).toContainText('10 phút1')
  await expect(page.locator('.admin-chart-card').nth(1)).toContainText('15 phút1')
  await expect(page.locator('.admin-chart-card').nth(1)).toContainText('20 phút1')
  await expect(page.locator('.admin-chart-card').first()).toContainText('Tối thứ 21')
  await expect(page.locator('.admin-chart-card').first()).toContainText('Tối thứ 31')
  await expect(page.locator('.admin-chart-card').first()).toContainText('Tối thứ 41')
  await expect(page.locator('.admin-chart-card').first()).toContainText('Chưa xếp được lịch1')
  await expect(page.locator('.admin-chart-card').nth(2)).toContainText('6,67 / 10')
  await expect(page.locator('.admin-chart-card').nth(2)).toContainText('2,5–4,51')
  await expect(page.locator('.admin-chart-card').nth(2)).toContainText('7–8,51')
  await expect(page.locator('.admin-chart-card').nth(2)).toContainText('9–101')
  await expect(page.locator('.admin-chart-card').nth(3)).toContainText('Phương trình2')
  await page.getByRole('button', { name: 'Xem chi tiết' }).first().click()
  await expect(page.getByText('Mong được học vui.')).toBeVisible()
  await expect(page.getByText('=1+1')).toBeVisible()
  await page.locator('.admin-survey-card').nth(1).getByRole('button', { name: 'Xem chi tiết' }).click()
  await expect(page.getByText('<img src=x onerror=alert(1)>')).toBeVisible()
  await expect(page.locator('.admin-detail-grid img')).toHaveCount(0)
  await page.getByRole('checkbox', { name: /Nhận câu trả lời mới/ }).check()
  await page.getByLabel('Thông báo khi đóng khảo sát').fill('Các em quay lại sau nhé!')
  await page.getByRole('button', { name: 'Lưu cấu hình' }).click()
  await expect(page.getByRole('status')).toContainText('Đã lưu trạng thái khảo sát')
  expect(savedSettings).toMatchObject({ is_open: true, closed_message: 'Các em quay lại sau nhé!' })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất CSV' }).click()
  const csvDownload = await download
  expect(csvDownload.suggestedFilename()).toMatch(/^k12-khao-sat-/)
  expect(await readFile(await csvDownload.path(), 'utf8')).toContain("\"'=1+1\"")
  const excelDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất Excel' }).click()
  const xlsx = await excelDownload
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/)
  const excelBytes = await readFile(await xlsx.path())
  expect(excelBytes.subarray(0, 2).toString()).toBe('PK')
  const sheets = unzipSync(excelBytes)
  const sheet = new TextDecoder().decode(sheets['xl/worksheets/sheet1.xml'])
  expect(sheet.match(/<row(?:\s|>)/g)).toHaveLength(4)
  expect(sheet).not.toContain('<f>')
  await page.getByLabel('Thời gian luyện tập').selectOption('15')
  await expect(page.locator('.admin-survey-card')).toHaveCount(1)
  await expect(page.locator('.admin-survey-card')).toContainText('TEST_K12_02')
  await expect(page.locator('.admin-chart-card').nth(1)).toContainText('15 phút1')
  await expect(page.locator('.admin-chart-card').nth(1)).toContainText('10 phút0')
  await page.getByLabel('Thời gian luyện tập').selectOption('')
  await page.getByLabel('Nickname hoặc ID').fill('TEST_K12_03')
  await expect(page.locator('.admin-survey-card')).toContainText('TEST_K12_03')
  await page.getByLabel('Nickname hoặc ID').fill('')
  await page.getByLabel('Buổi học').selectOption('thu-4')
  await expect(page.locator('.admin-survey-card')).toContainText('TEST_K12_01')
  await page.getByLabel('Buổi học').selectOption('')
  await page.getByLabel('Điểm Toán').selectOption('9-10')
  await expect(page.locator('.admin-survey-card')).toContainText('TEST_K12_03')
  await page.getByLabel('Điểm Toán').selectOption('')
  await page.getByRole('checkbox', { name: /Nhận câu trả lời mới/ }).uncheck()
  await page.getByRole('button', { name: 'Lưu cấu hình' }).click()
  await expect(page.locator('.admin-summary-card').nth(1)).toContainText('Đang đóng')
  expect(savedSettings).toMatchObject({ is_open: false, closed_message: 'Các em quay lại sau nhé!' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible()
  await expect(page.locator('.admin-summary-card').nth(1)).toContainText('Đang đóng')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập quản trị' })).toBeVisible()
})

test('tài khoản không được cấp quyền không thấy dashboard', async ({ page }) => {
  const userId = 'ab2301f4-f0ea-4379-b6cd-9aae2148ad60'
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'user@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-11-29T00:00:00Z' }
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const session = { access_token: `${header}.${payload}.signature`, refresh_token: 'mock-refresh-token', token_type: 'bearer', expires_in: 3600, user }
  let privilegedReads = 0
  await page.route('**/mock-supabase/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) })
    if (path.endsWith('/auth/v1/user')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) })
    if (path.endsWith('/rest/v1/admin_users')) return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
    if (path.includes('/rest/v1/student_surveys') || path.includes('/rest/v1/survey_settings')) privilegedReads++
    return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'permission denied' }) })
  })
  await page.goto('/admin')
  await page.getByLabel('Email').fill('user@example.com')
  await page.getByLabel('Mật khẩu').fill('mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Không có quyền quản trị' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toHaveCount(0)
  expect(privilegedReads).toBe(0)
})

test('thống kê và phân trang dùng đủ dữ liệu qua nhiều lô API', async ({ page }) => {
  const userId = '6fe75ea3-23dd-4898-b7b3-e70e94db6c8e'
  const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-11-29T00:00:00Z' }
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  const session = { access_token: `${header}.${payload}.signature`, refresh_token: 'mock-refresh-token', token_type: 'bearer', expires_in: 3600, user }
  const rows = Array.from({ length: 501 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, nickname: `TEST_K12_${index}`,
    daily_study_minutes: 10, math_score: 5, available_days: ['thu-2'], schedule_undecided: false,
    schedule_note: '', weak_math_topics: ['Phương trình'], other_math_topic: '', learning_difficulties: [],
    other_difficulty: '', additional_note: '', recruitment_statement: '', created_at: '2026-11-29T00:00:00Z',
    updated_at: '2026-11-29T00:00:00Z', schema_version: 1,
  }))
  const offsets: number[] = []
  await page.route('**/mock-supabase/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    if (path.endsWith('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) })
    if (path.endsWith('/auth/v1/user')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) })
    if (path.endsWith('/rest/v1/admin_users')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_id: userId }) })
    if (path.endsWith('/rest/v1/survey_settings')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 1, is_open: false, closed_message: 'Đóng', updated_at: '2026-11-29T00:00:00Z' }) })
    if (path.endsWith('/rest/v1/student_surveys')) {
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 500)
      offsets.push(offset)
      const batch = rows.slice(offset, offset + limit)
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `${offset}-${offset + batch.length - 1}/${rows.length}` }, body: JSON.stringify(batch) })
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })
  await page.goto('/admin')
  await page.getByLabel('Email').fill('admin@example.com')
  await page.getByLabel('Mật khẩu').fill('mock-password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.locator('.admin-summary-card').first()).toContainText('501')
  await expect(page.locator('.admin-chart-card').nth(1)).toContainText('10 phút501')
  await expect(page.locator('.admin-survey-card')).toHaveCount(25)
  expect(offsets).toEqual([0, 500])
})

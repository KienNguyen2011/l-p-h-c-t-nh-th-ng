import { randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import accounts from '../api/student-accounts'
import changePassword from '../api/student-password'
import { studentEmail } from '../src/lib/student-identity'

const localRoot = new URL('../.local-k12/supabase-v3-content-test/', import.meta.url)
const lines = (await readFile(new URL('local-env.txt', localRoot), 'utf8')).split(/\r?\n/)
const env = Object.fromEntries(lines.filter((line) => /^[A-Z_]+=/.test(line)).map((line) => {
  const at = line.indexOf('=')
  return [line.slice(0, at), line.slice(at + 1).replace(/^"|"$/g, '')]
}))
const url = env.API_URL
const anonKey = env.ANON_KEY
const serviceKey = env.SERVICE_ROLE_KEY
if (process.env.K12_LOCAL_CONTENT_TEST !== '1' || !url || !anonKey || !serviceKey ||
  new URL(url).hostname !== '127.0.0.1' || new URL(url).port !== '55321') {
  throw new Error('Chỉ chạy với Supabase Local V3 trên 127.0.0.1:55321.')
}
process.env.SUPABASE_URL = url
process.env.SUPABASE_SECRET_KEY = serviceKey
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = anonKey
process.env.K12_ALLOW_LOCAL_SUPABASE = '1'
process.env.K12_LOCAL_SUPABASE_PORT = '55321'
const auth = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
const service = createClient(url, serviceKey, { auth })
const client = () => createClient(url, anonKey, { auth })
const secret = () => `Local-${randomBytes(18).toString('base64url')}aA1!`
const suffix = randomBytes(4).toString('hex')
const admin = { email: `v3-content-${suffix}@example.test`, password: secret() }
const { data: created, error: adminError } = await service.auth.admin.createUser({
  email: admin.email, password: admin.password, email_confirm: true,
})
if (adminError || !created.user) throw new Error('Không tạo được Admin giả trên Local.')
if ((await service.from('admin_users').insert({ user_id: created.user.id })).error) {
  throw new Error('Không cấp được quyền Admin giả trên Local.')
}
const teacher = client()
const { data: teacherLogin, error: loginError } = await teacher.auth.signInWithPassword(admin)
if (loginError || !teacherLogin.session) throw new Error('Admin giả không đăng nhập được Local.')

const students: { username: string; password: string; profileId: string }[] = []
for (const [index, minutes] of [10, 20].entries()) {
  const { data: profileId, error: profileError } = await teacher.rpc('admin_create_student_manual', {
    p_nickname: `Học sinh giả ${index + 1}`, p_minutes: minutes,
  })
  if (profileError || !profileId) throw new Error('Không tạo được hồ sơ học sinh giả trên Local.')
  const username = `v3_local_${suffix}_${index + 1}`
  const request = new Request('http://127.0.0.1:55321/api/student-accounts', {
    method: 'POST', headers: { Authorization: `Bearer ${teacherLogin.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create', profileId, username, consentConfirmed: true }),
  })
  const response = await accounts.fetch(request)
  if (response.status !== 200) throw new Error('Không tạo được tài khoản học sinh giả trên Local.')
  const temporary = (await response.json()).password as string
  const student = client()
  const { data: firstLogin, error: firstError } = await student.auth.signInWithPassword({
    email: studentEmail(username), password: temporary,
  })
  if (firstError || !firstLogin.session) throw new Error('Tài khoản học sinh giả không đăng nhập được Local.')
  const password = secret()
  const change = await changePassword.fetch(new Request('http://127.0.0.1:55321/api/student-password', {
    method: 'POST', headers: { Authorization: `Bearer ${firstLogin.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: temporary, password }),
  }))
  if (change.status !== 200) throw new Error('Không đổi được mật khẩu học sinh giả trên Local.')
  students.push({ username, password, profileId })
}
await writeFile(new URL('local-test-users.json', localRoot), JSON.stringify({ admin, students }), { mode: 0o600 })
console.log('Đã tạo một Admin và hai học sinh giả trên Supabase Local; thông tin đăng nhập chỉ lưu trong thư mục local bị ignore.')

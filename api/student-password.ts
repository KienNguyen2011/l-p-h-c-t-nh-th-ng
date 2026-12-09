import { randomUUID } from 'node:crypto'
import { studentEmail } from '../src/lib/student-identity.js'
import { ApiError, errorResponse, json, readServerConfig, requireUser,
  revokeStudentSessionsWithPassword, serviceClient, verifyStudentPassword } from '../server/k12-server.js'

async function handle(request: Request) {
  if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405)
  const config = readServerConfig()
  const service = serviceClient(config)
  const { user } = await requireUser(request, service)
  let body: unknown
  try { body = await request.json() }
  catch { throw new ApiError(400, 'invalid_json', 'Dữ liệu đặt mật khẩu không hợp lệ.') }
  const input = body && typeof body === 'object' ? body as Record<string, unknown> : {}
  const currentPassword = input.currentPassword
  const password = input.password
  if (typeof currentPassword !== 'string' || currentPassword.length > 128
    || typeof password !== 'string' || password.length < 10 || password.length > 128
    || currentPassword === password) {
    throw new ApiError(400, 'password_length', 'Mật khẩu cần từ 10 đến 128 ký tự.')
  }
  const { data: profile, error: profileError } = await service.from('student_profiles')
    .select('id,status,username').eq('auth_user_id', user.id).maybeSingle()
  if (profileError) throw new ApiError(503, 'profile_check_failed', 'Chưa kiểm tra được hồ sơ học sinh.')
  if (!profile || !['pending', 'active'].includes(profile.status)
    || !profile.username || !user.email_confirmed_at
    || user.email?.toLowerCase() !== studentEmail(profile.username)) {
    throw new ApiError(403, 'student_not_eligible', 'Tài khoản chưa liên kết hoặc đã bị khóa.')
  }
  const email = studentEmail(profile.username)
  await verifyStudentPassword(config, email, currentPassword, user.id)
  const operationId = randomUUID()
  const { error: beginError } = await service.rpc('server_begin_student_password_change', {
    p_auth_user_id: user.id, p_operation_id: operationId,
  })
  if (beginError) throw new ApiError(409, 'password_change_in_progress', 'Tài khoản đang được cấp lại mật khẩu. Hãy thử đăng nhập lại hoặc liên hệ anh.')
  try {
    await revokeStudentSessionsWithPassword(config, email, currentPassword, user.id)
    const { error: passwordError } = await service.auth.admin.updateUserById(user.id, { password })
    if (passwordError) throw new ApiError(502, 'password_update_failed', 'Chưa đặt được mật khẩu. Hãy thử lại.')
  } catch (error) {
    await service.rpc('server_abort_student_password_change', {
      p_auth_user_id: user.id, p_operation_id: operationId,
    })
    throw error
  }
  const { error: activationError } = await service.rpc('server_complete_student_password_change', {
    p_auth_user_id: user.id, p_operation_id: operationId,
  })
  if (activationError) {
    throw new ApiError(502, 'activation_incomplete', 'Mật khẩu đã đổi nhưng hồ sơ chưa mở. Hãy đăng nhập lại hoặc liên hệ anh.')
  }
  return json({ status: 'password_changed' })
}

export default { async fetch(request: Request) {
  try { return await handle(request) }
  catch (error) { return errorResponse(error) }
} }

import { ApiError, errorResponse, json, readServerConfig, requireUser, serviceClient } from '../server/k12-server'

async function handle(request: Request) {
  if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405)
  const config = readServerConfig()
  const service = serviceClient(config)
  const { user } = await requireUser(request, service)
  let body: unknown
  try { body = await request.json() }
  catch { throw new ApiError(400, 'invalid_json', 'Dữ liệu đặt mật khẩu không hợp lệ.') }
  const password = body && typeof body === 'object' ? (body as Record<string, unknown>).password : null
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    throw new ApiError(400, 'password_length', 'Mật khẩu cần từ 10 đến 128 ký tự.')
  }
  const { data: profile, error: profileError } = await service.from('student_profiles')
    .select('id,status,invite_email').eq('auth_user_id', user.id).maybeSingle()
  if (profileError) throw new ApiError(503, 'profile_check_failed', 'Chưa kiểm tra được hồ sơ học sinh.')
  if (!profile || !['pending', 'active'].includes(profile.status)
    || !user.email_confirmed_at || user.email?.toLowerCase() !== profile.invite_email) {
    throw new ApiError(403, 'student_not_eligible', 'Tài khoản chưa được xác nhận, chưa liên kết hoặc đã bị khóa.')
  }
  const { error: passwordError } = await service.auth.admin.updateUserById(user.id, { password })
  if (passwordError) throw new ApiError(502, 'password_update_failed', 'Chưa đặt được mật khẩu. Hãy thử lại.')
  const { error: activationError } = await service.rpc('server_activate_student', { p_auth_user_id: user.id })
  if (activationError) {
    throw new ApiError(502, 'activation_incomplete', 'Mật khẩu đã được đổi; hồ sơ chưa kích hoạt. Hãy thử lại hoặc báo cho anh.')
  }
  return json({ status: 'active' })
}

export default { async fetch(request: Request) {
  try { return await handle(request) }
  catch (error) { return errorResponse(error) }
} }

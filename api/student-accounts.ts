import { randomBytes, randomUUID } from 'node:crypto'
import { studentEmail, usernamePattern, normalizeUsername } from '../src/lib/student-identity.js'
import {
  ApiError, errorResponse, json, readServerConfig, requireAdmin, requireUser,
  revokeStudentSessionsWithPassword, serviceClient,
} from '../server/k12-server.js'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function temporaryPassword() {
  return `${randomBytes(21).toString('base64url')}aA1!`
}

async function handle(request: Request) {
  if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405)
  const config = readServerConfig()
  const service = serviceClient(config)
  const { user } = await requireUser(request, service)
  await requireAdmin(service, user.id)

  let body: unknown
  try { body = await request.json() }
  catch { throw new ApiError(400, 'invalid_json', 'Dữ liệu tài khoản không hợp lệ.') }
  if (!body || typeof body !== 'object') throw new ApiError(400, 'invalid_request', 'Thiếu thông tin tài khoản.')
  const input = body as Record<string, unknown>
  const profileId = input.profileId
  if (typeof profileId !== 'string' || !uuidPattern.test(profileId)) {
    throw new ApiError(400, 'invalid_profile', 'Mã hồ sơ không hợp lệ.')
  }

  if (input.action === 'create') {
    const username = typeof input.username === 'string' ? normalizeUsername(input.username) : ''
    if (!usernamePattern.test(username) || input.consentConfirmed !== true) {
      throw new ApiError(400, 'invalid_request', 'Username hoặc xác nhận đồng ý không hợp lệ.')
    }
    const { error: prepareError } = await service.rpc('server_prepare_student_account', {
      p_profile_id: profileId, p_username: username, p_consent_confirmed: true,
    })
    if (prepareError) throw new ApiError(409, 'account_preparation_failed', prepareError.message)
    const { data: profile, error: profileError } = await service.from('student_profiles')
      .select('id,student_code,username,account_link_nonce,auth_user_id,status').eq('id', profileId).single()
    if (profileError || !profile || profile.username !== username
      || !profile.account_link_nonce || !uuidPattern.test(profile.account_link_nonce)
      || profile.auth_user_id || profile.status !== 'pending') {
      throw new ApiError(409, 'profile_not_ready', 'Hồ sơ chưa sẵn sàng tạo tài khoản.')
    }
    const password = temporaryPassword()
    const { data, error } = await service.auth.admin.createUser({
      email: studentEmail(username), password, email_confirm: true,
      user_metadata: { k12_profile_id: profileId, k12_link_nonce: profile.account_link_nonce },
    })
    if (error || !data.user) {
      const localDetail = config.supabaseUrl.startsWith('http://')
        ? ` [Local Auth: ${error?.code ?? 'unknown'}; ${error?.message ?? 'no user returned'}]`
        : ''
      throw new ApiError(409, 'account_creation_failed',
        `Chưa tạo được tài khoản. Kiểm tra username và cấu hình Auth rồi thử lại.${localDetail}`)
    }
    const { data: linked, error: linkError } = await service.from('student_profiles')
      .select('auth_user_id,must_change_password').eq('id', profileId).single()
    if (linkError || linked?.auth_user_id !== data.user.id || !linked.must_change_password) {
      throw new ApiError(503, 'auth_link_incomplete',
        'Auth đã tạo tài khoản nhưng chưa xác minh được liên kết. Hãy kiểm tra hồ sơ trước khi cấp lại.')
    }
    return json({ status: 'created', username, password, studentCode: profile.student_code })
  }

  if (input.action === 'reset') {
    const { data: profile, error: profileError } = await service.from('student_profiles')
      .select('id,student_code,username,auth_user_id,status').eq('id', profileId).single()
    if (profileError || !profile || !profile.username || !profile.auth_user_id
      || profile.status === 'withdrawn') {
      throw new ApiError(409, 'profile_not_ready', 'Tài khoản chưa sẵn sàng cấp lại mật khẩu.')
    }
    const email = studentEmail(profile.username)
    const { data: auth, error: authError } = await service.auth.admin.getUserById(profile.auth_user_id)
    if (authError || !auth.user || auth.user.email?.toLowerCase() !== email) {
      throw new ApiError(409, 'auth_link_mismatch', 'Liên kết Auth cần được kiểm tra thủ công.')
    }
    const operationId = randomUUID()
    const { data: lockedUserId, error: beginError } = await service.rpc('server_begin_student_password_reset', {
      p_profile_id: profileId, p_operation_id: operationId,
    })
    if (beginError || lockedUserId !== profile.auth_user_id) {
      throw new ApiError(409, 'reset_in_progress', 'Chưa bắt đầu được lần cấp lại mật khẩu. Hãy tải lại hồ sơ.')
    }
    const password = temporaryPassword()
    try {
      const { error: updateError } = await service.auth.admin.updateUserById(lockedUserId, { password })
      if (updateError) throw new ApiError(502, 'password_update_failed', 'Chưa đổi được mật khẩu Auth.')
      await revokeStudentSessionsWithPassword(config, email, password, lockedUserId)
    } catch (error) {
      await service.rpc('server_finish_student_password_reset', {
        p_profile_id: profileId, p_operation_id: operationId,
      })
      throw error
    }
    const { error: finishError } = await service.rpc('server_finish_student_password_reset', {
      p_profile_id: profileId, p_operation_id: operationId,
    })
    if (finishError) throw new ApiError(503, 'reset_finish_failed', 'Chưa xác minh được lần cấp lại; hãy kiểm tra hồ sơ.')
    return json({ status: 'reset', username: profile.username, password, studentCode: profile.student_code })
  }
  throw new ApiError(400, 'invalid_action', 'Thao tác tài khoản không hợp lệ.')
}

export default { async fetch(request: Request) {
  try { return await handle(request) }
  catch (error) { return errorResponse(error) }
} }

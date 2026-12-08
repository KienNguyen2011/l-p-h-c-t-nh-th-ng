import { ApiError, errorResponse, json, readServerConfig, requireAdmin, requireUser, serviceClient, userClient } from '../server/k12-server'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function handle(request: Request) {
  if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405)
  const config = readServerConfig()
  const service = serviceClient(config)
  const { user, token } = await requireUser(request, service)
  await requireAdmin(service, user.id)

  let body: unknown
  try { body = await request.json() }
  catch { throw new ApiError(400, 'invalid_json', 'Dữ liệu lời mời không hợp lệ.') }
  if (!body || typeof body !== 'object') throw new ApiError(400, 'invalid_request', 'Thiếu thông tin lời mời.')
  const input = body as Record<string, unknown>
  const profileId = input.profileId
  const email = input.email
  if (typeof profileId !== 'string' || !uuidPattern.test(profileId)
    || typeof email !== 'string' || email.length > 254
    || typeof input.consentConfirmed !== 'boolean') {
    throw new ApiError(400, 'invalid_request', 'Hồ sơ, email hoặc xác nhận đồng ý không hợp lệ.')
  }
  const canonicalEmail = email.trim().toLowerCase()

  const scoped = userClient(config, token)
  const { error: prepareError } = await scoped.rpc('admin_prepare_student_invitation', {
    p_profile_id: profileId,
    p_email: canonicalEmail,
    p_consent_confirmed: input.consentConfirmed,
  })
  if (prepareError) throw new ApiError(409, 'invite_preparation_failed', prepareError.message)
  const { data: profile, error: profileError } = await service.from('student_profiles')
    .select('id,invite_email,auth_user_id,status').eq('id', profileId).single()
  if (profileError || !profile || profile.status !== 'pending' || !profile.invite_email) {
    throw new ApiError(409, 'profile_not_ready', 'Hồ sơ chưa sẵn sàng để mời.')
  }
  if (profile.invite_email !== canonicalEmail) {
    throw new ApiError(409, 'invite_email_changed', 'Email hồ sơ đã khác yêu cầu. Hãy tải lại hồ sơ trước khi mời.')
  }

  const redirectTo = `${config.siteOrigin}/student/set-password`
  let delivery: 'invitation' | 'recovery' = 'invitation'
  if (profile.auth_user_id) {
    const { data: existing, error: existingError } = await service.auth.admin.getUserById(profile.auth_user_id)
    if (existingError || !existing.user || existing.user.email?.toLowerCase() !== profile.invite_email) {
      throw new ApiError(409, 'auth_link_mismatch', 'Liên kết tài khoản Auth cần được kiểm tra thủ công.')
    }
    if (existing.user.email_confirmed_at) {
      const { error } = await service.auth.resetPasswordForEmail(profile.invite_email, { redirectTo })
      if (error) throw new ApiError(502, 'recovery_email_failed', 'Chưa gửi được email đặt lại mật khẩu. Hãy kiểm tra cấu hình email.')
      delivery = 'recovery'
    } else {
      const { error } = await service.auth.admin.inviteUserByEmail(profile.invite_email, { redirectTo })
      if (error) throw new ApiError(502, 'invite_email_failed', 'Chưa gửi lại được lời mời. Hãy kiểm tra SMTP và giới hạn gửi email.')
    }
  } else {
    const { data, error } = await service.auth.admin.inviteUserByEmail(profile.invite_email, { redirectTo })
    if (error || !data.user) {
      throw new ApiError(502, 'invite_email_failed', 'Chưa gửi được lời mời. Hồ sơ vẫn ở trạng thái chờ để thử lại.')
    }
    const { data: linked, error: linkError } = await service.from('student_profiles')
      .select('auth_user_id').eq('id', profileId).single()
    if (linkError || linked?.auth_user_id !== data.user.id) {
      throw new ApiError(500, 'auth_link_incomplete', 'Lời mời đã gửi nhưng liên kết hồ sơ cần được kiểm tra thủ công.')
    }
  }

  const { error: markError } = await scoped.rpc('admin_mark_student_invited', { p_profile_id: profileId })
  if (markError) return json({ status: 'sent', delivery, warning: 'Email đã gửi; thời điểm mời chưa lưu được.' }, 202)
  return json({ status: 'sent', delivery })
}

export default { async fetch(request: Request) {
  try { return await handle(request) }
  catch (error) { return errorResponse(error) }
} }

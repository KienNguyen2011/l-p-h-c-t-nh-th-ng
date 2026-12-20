import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const k12Host = 'aefwauddlaywblmnthhg.supabase.co'

export interface ServerConfig {
  supabaseUrl: string
  secretKey: string
  publishableKey: string
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

export function readServerConfig(): ServerConfig {
  const supabaseUrl = process.env.SUPABASE_URL?.trim()
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim()
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!supabaseUrl || !secretKey || !publishableKey) {
    throw new ApiError(503, 'configuration_missing', 'Chưa cấu hình dịch vụ tài khoản học sinh.')
  }
  let url: URL
  try { url = new URL(supabaseUrl) }
  catch { throw new ApiError(503, 'configuration_invalid', 'Cấu hình URL tài khoản học sinh không hợp lệ.') }
  const localPort = process.env.K12_LOCAL_SUPABASE_PORT ?? '54321'
  const local = process.env.K12_ALLOW_LOCAL_SUPABASE === '1'
    && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
    && /^\d{2,5}$/.test(localPort) && url.port === localPort
  if ((!local && (url.protocol !== 'https:' || url.hostname !== k12Host))
    || url.pathname !== '/' || url.search || url.hash) {
    throw new ApiError(503, 'wrong_project', 'Dịch vụ tài khoản không trỏ tới Supabase K12.')
  }
  return { supabaseUrl: url.origin, secretKey, publishableKey }
}

const authOptions = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }

export function serviceClient(config: ServerConfig) {
  return createClient(config.supabaseUrl, config.secretKey, { auth: authOptions })
}

export function userClient(config: ServerConfig, token: string) {
  return createClient(config.supabaseUrl, config.publishableKey, {
    auth: authOptions,
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
}

export function publicClient(config: ServerConfig) {
  return createClient(config.supabaseUrl, config.publishableKey, { auth: authOptions })
}

export async function verifyStudentPassword(
  config: ServerConfig, email: string, password: string, expectedUserId: string,
) {
  const client = publicClient(config)
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.user || data.user.id !== expectedUserId) {
    if (data.user) await client.auth.signOut({ scope: 'local' })
    throw new ApiError(403, 'password_verification_failed', 'Mật khẩu hiện tại không đúng hoặc tài khoản chưa sẵn sàng.')
  }
  const { error: signOutError } = await client.auth.signOut({ scope: 'local' })
  if (signOutError) throw new ApiError(502, 'session_cleanup_failed', 'Chưa xác minh xong phiên kiểm tra. Hãy thử lại.')
}

// Đăng nhập ngắn bằng mật khẩu đã xác minh rồi signOut(global) là cách Supabase
// thu hồi refresh token của mọi phiên. JWT cũ còn hạn được RLS chặn riêng.
export async function revokeStudentSessionsWithPassword(
  config: ServerConfig, email: string, password: string, expectedUserId: string,
) {
  const client = publicClient(config)
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.user || data.user.id !== expectedUserId) {
    if (data.user) await client.auth.signOut({ scope: 'local' })
    throw new ApiError(403, 'password_verification_failed', 'Mật khẩu hiện tại không đúng hoặc tài khoản chưa sẵn sàng.')
  }
  const { error: signOutError } = await client.auth.signOut({ scope: 'global' })
  if (signOutError) throw new ApiError(502, 'session_revoke_failed', 'Chưa thu hồi được phiên cũ. Hãy thử lại.')
}

export async function requireUser(request: Request, service: SupabaseClient): Promise<{ user: User; token: string }> {
  const match = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get('authorization') ?? '')
  if (!match) throw new ApiError(401, 'login_required', 'Cần đăng nhập để thực hiện thao tác này.')
  const token = match[1]
  const { data, error } = await service.auth.getUser(token)
  if (error || !data.user) throw new ApiError(401, 'session_invalid', 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.')
  return { user: data.user, token }
}

export async function requireAdmin(service: SupabaseClient, userId: string) {
  const { data, error } = await service.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw new ApiError(503, 'admin_check_failed', 'Chưa kiểm tra được quyền Admin.')
  if (!data) throw new ApiError(403, 'admin_required', 'Tài khoản này không có quyền Admin.')
}

export function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) return json({ code: error.code, message: error.message }, error.status)
  return json({ code: 'internal_error', message: 'Có lỗi khi xử lý. Vui lòng thử lại hoặc báo cho anh.' }, 500)
}

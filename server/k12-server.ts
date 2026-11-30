import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const k12Host = 'aefwauddlaywblmnthhg.supabase.co'

export interface ServerConfig {
  supabaseUrl: string
  secretKey: string
  publishableKey: string
  siteOrigin: string
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

export function readServerConfig(): ServerConfig {
  const supabaseUrl = process.env.SUPABASE_URL?.trim()
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim()
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  const siteUrl = process.env.STUDENT_SITE_URL?.trim()
  if (!supabaseUrl || !secretKey || !publishableKey || !siteUrl) {
    throw new ApiError(503, 'configuration_missing', 'Chưa cấu hình dịch vụ tài khoản học sinh.')
  }
  let url: URL
  let site: URL
  try { url = new URL(supabaseUrl); site = new URL(siteUrl) }
  catch { throw new ApiError(503, 'configuration_invalid', 'Cấu hình URL tài khoản học sinh không hợp lệ.') }
  if (url.protocol !== 'https:' || url.hostname !== k12Host || url.pathname !== '/' || url.search || url.hash) {
    throw new ApiError(503, 'wrong_project', 'Dịch vụ tài khoản không trỏ tới Supabase K12.')
  }
  if (!['https:', 'http:'].includes(site.protocol) || (site.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(site.hostname))
    || site.pathname !== '/' || site.search || site.hash) {
    throw new ApiError(503, 'site_url_invalid', 'STUDENT_SITE_URL cần là origin HTTPS của website K12.')
  }
  return { supabaseUrl: url.origin, secretKey, publishableKey, siteOrigin: site.origin }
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

import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

// Publishable key được phép xuất hiện trong frontend. Mọi quyền truy cập dữ liệu
// vẫn phải được giới hạn bằng GRANT và RLS tại Supabase.
export const supabase = url && publishableKey
  ? createClient(url, publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null

export function requireSupabase() {
  if (!supabase) throw new Error('Website chưa được cấu hình kết nối Supabase.')
  return supabase
}

// Định danh Auth kỹ thuật. Không hiển thị email này trong giao diện học sinh.
// Không có hộp thư cho subdomain này; createUser(email_confirm: true) không gửi thư.
export const studentEmailDomain = 'students.lophoctinhthuong.vercel.app'
export const usernamePattern = /^[a-z][a-z0-9_]{2,23}$/

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase()
}

export function studentEmail(username: string) {
  const canonical = normalizeUsername(username)
  if (!usernamePattern.test(canonical)) throw new Error('Username không hợp lệ.')
  return `${canonical}@${studentEmailDomain}`
}

export function suggestUsername(nickname: string, studentCode = '') {
  const source = nickname.trim() || studentCode
  const ascii = source.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase()
  const suggested = ascii.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24)
  if (usernamePattern.test(suggested)) return suggested
  return studentCode.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'hoc_sinh'
}

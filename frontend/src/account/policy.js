export const accounts = import.meta.env?.VITE_ACCOUNTS === 'true'
export const pendingAccess = (user,path) => Boolean(user?.emailVerificationRequired && path!=='/verification-pending')
export const emailLabel = user => user?.emailVerified ? 'Email verified' :
  user?.emailVerificationRequired ? 'Email verification required' : 'Email unconfirmed'
const floor = import.meta.env?.DEV && import.meta.env?.VITE_BETA !== 'true' ? 8 : 15
const configured = Number(import.meta.env?.VITE_PASSWORD_MINIMUM || floor)
export const minimum = Number.isInteger(configured) && configured >= floor && configured <= 72 ? configured : floor
export const guidance = `Use at least ${minimum} characters and at most 72 UTF-8 bytes. Avoid common phrases and repeated patterns.`

// Mirrors PasswordPolicy. Compare a temporary copy, never change the submitted password.
const blocked = new Set([
  'admin', 'passw0rd', 'pssw0rd', 'pssword', 'passwordone', 'pasword', 'passwort',
  'p4ssword', 'p4ssw0rd', 'pa55word', 'pa55w0rd', 'passwd',
  'passwords', 'passcode', 'qwertyui', 'qwertyuiopasdfgh',
  'asdfghjk', 'asdfghjkl', 'asdf', 'zxcvbnm', 'qwe', 'qwertyabc',
  'abc', 'abcd', 'abcdefgh', 'abcdef', 'abcabc', 'abc123abc', '1q2w3e4r',
  '1q2w3e4r5t', '1qaz2wsx', '1qaz2wsx3edc', 'q1w2e3r4', 'q1w2e3r4t5', 'abcd1234', '1234abcd', '123456a', '123456abc', '123456789a',
  '1qazxsw2', 'qazwsx', 'qazwsxedc', 'qwe123',
  'asdfgh', 'asdfghj', 'qwert', 'qwertyu', 'qweasdzxc', 'qazxsw', 'zxcvbn',
  'monkey', 'sunshine', 'baseball', 'football', 'basketball', 'princess', 'superman',
  'dragon', 'computer', 'master', 'michael', 'jessica', 'charlie', 'chocolate',
  'trustno', 'whatever', 'internet', 'starwars', 'pokemon', 'samsung', 'freedom',
  'liverpool', 'linkedin', 'adobe', 'shadow', 'default', 'secret', 'test', 'testing',
  'india', 'indian', 'bangalore', 'newdelhi', 'hello', 'helloworld',
  '12345678', '123456789', '1234567890', '123123123', '11223344', '12344321',
  'password', 'passwordpassword', 'mypassword', 'thisisapassword', 'changeme',
  'letmein', 'iloveyou', 'administrator', 'welcome', 'correcthorsebatterystaple',
  'madeasi', 'mediqueue', 'madeasipassword', 'mediqueuepassword',
  'welcometomadeasi', 'welcometomediqueue', 'qwerty', 'qwertyuiop',
  'qwertyuiopasdfghjkl', 'qwertyuiopasdfghjklzxcvbnm', 'abcdefghijklmnopqrstuvwxyz'
])

function isCommon(password) {
  const compact = password.normalize('NFKC').toLowerCase().replace(/[\p{White_Space}\p{Cf}_!#@.-]/gu, '')
  if (compact.length < 2 || /^(.+?)\1+$/su.test(compact)) return true
  const words = compact.replace(/[\p{P}\p{S}]/gu, '')
  return blocked.has(words) || blocked.has(words.replace(/\p{Nd}+$/u, '')) ||
    (/^[0-9]{8,}$/.test(words) && ('0123456789'.repeat(9).includes(words) || '9876543210'.repeat(9).includes(words)))
}

export function passwordIssue(password, confirmation, min = minimum) {
  if (/[\0\uD800-\uDFFF]/u.test(password))
    return 'Remove null characters or incomplete Unicode characters from your password.'
  if (!password.trim() || password.length > 72 || [...password].length < min || new TextEncoder().encode(password).length > 72)
    return guidance
  if (isCommon(password)) return 'Choose a less common password or passphrase.'
  if (password !== confirmation) return 'Passwords do not match.'
  return ''
}

export function takeLink(location, history) {
  const tokens = new URLSearchParams(location.hash.slice(1)).getAll('token')
  history.replaceState(history.state, '', location.pathname)
  return tokens.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(tokens[0]) ? tokens[0] : ''
}

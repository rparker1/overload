import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { useAuth, INTRO_SEEN } from '../state/auth'
import { Glass } from '../ui/Glass'
import { Logo } from '../ui/Logo'

type Mode = 'in' | 'up'
const USERNAME = /^[a-z0-9_]{3,20}$/

/** Sign in or create an account; shown whenever nobody is signed in. */
export function Auth({ hasData }: { hasData: boolean }) {
  const { auth, owner, notice, setWantSignIn } = useAuth()
  // a phone that already belongs to an account is signing back in, not registering
  const [mode, setMode] = useState<Mode>(hasData && !owner ? 'up' : 'in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  const run = async (job: () => Promise<string | void>) => {
    setError(null); setInfo(null); setWorking(true)
    try { const msg = await job(); if (msg) setInfo(msg) }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Try again') }
    finally { setWorking(false) }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = username.trim().toLowerCase()
    if (mode === 'up' && !USERNAME.test(name)) return setError('Usernames are 3–20 letters, numbers or _')
    if (password.length < 8) return setError('Use at least 8 characters for the password')
    void run(async () => {
      localStorage.setItem(INTRO_SEEN, '1')
      if (mode === 'in') return void await auth.signIn(email.trim(), password)
      if ((await auth.signUp(email.trim(), password, name)) === 'confirm') return 'Check your email to finish signing up.'
    })
  }
  const forgot = () => email.trim()
    ? void run(async () => { await auth.resetPassword(email.trim()); return 'Check your email for a link to reset your password.' })
    : setError('Enter your email first')

  return (
    <div className="screen auth">
      <div className="auth-logo"><Logo /></div>
      <h1 className="h1">{owner ? 'Sign in again' : mode === 'in' ? 'Welcome back' : 'Create your account'}</h1>
      {owner ? <p className="empty auth-note">Your data is safe on this phone. Sign in to the same account to keep syncing.</p>
        : hasData && <p className="empty auth-note">Create an account to keep your data and add friends</p>}
      <Glass>
        <div role="tablist" aria-label="Account" className="unit-switch auth-tabs">
          {(['in', 'up'] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m}
              onClick={() => { setMode(m); setError(null); setInfo(null) }}>{m === 'in' ? 'Sign in' : 'Create account'}</button>
          ))}
        </div>
        <form onSubmit={submit} noValidate>
          <div className="field"><label className="lb" htmlFor="a-email">Email</label>
            <input id="a-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          {mode === 'up' && (
            <div className="field"><label className="lb" htmlFor="a-user">Username</label>
              <input id="a-user" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username}
                onChange={(e) => setUsername(e.target.value)} aria-describedby="a-user-hint" />
              <span id="a-user-hint" className="auth-hint">Friends find you by this. 3–20 letters, numbers or _</span></div>
          )}
          <div className="field"><label className="lb" htmlFor="a-pass">Password</label>
            <input id="a-pass" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password}
              onChange={(e) => setPassword(e.target.value)} /></div>
          {(error ?? notice) && <p role="alert" className="auth-error">{error ?? notice}</p>}
          {info && <p role="status" className="toast-inline">{info}</p>}
          <motion.button type="submit" className="btn-primary" whileTap={{ scale: 0.96 }} disabled={working}>
            {mode === 'in' ? 'Sign in' : 'Create account'}</motion.button>
        </form>
        <button type="button" className="link-btn" onClick={forgot} disabled={working}>Forgot password</button>
        {owner && <button type="button" className="link-btn" onClick={() => setWantSignIn(false)}>Not now</button>}
      </Glass>
    </div>
  )
}

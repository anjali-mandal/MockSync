import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { getErrorMessage } from '../api/client'
import Brand from '../components/Brand'

const EXPERIENCE_LEVELS = ['Fresher', 'Junior', 'Mid-Level']

export default function SignupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    skills: '',
    experience_level: 'Fresher',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const skills = [...new Set(form.skills.split(',').map((skill) => skill.trim()).filter(Boolean))]
      await signUp({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        skills,
        experience_level: form.experience_level,
      })
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to create your account. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page auth-page-signup">
      <header className="auth-header">
        <Brand />
        <p>Already have an account? <Link to="/login">Sign in</Link></p>
      </header>
      <section className="auth-card signup-card" aria-labelledby="signup-title">
        <div className="auth-heading">
          <span className="eyebrow">START PRACTICING</span>
          <h1 id="signup-title">Create your profile.</h1>
          <p>Meet peers and practice together.</p>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="full_name">Full name</label>
          <div className="input-wrap">
            <UserRound size={18} aria-hidden="true" />
            <input id="full_name" name="full_name" type="text" autoComplete="name" placeholder="Your name" value={form.full_name} onChange={updateField} required />
          </div>
          <label className="field-label" htmlFor="email">Email address</label>
          <div className="input-wrap">
            <Mail size={18} aria-hidden="true" />
            <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={updateField} required />
          </div>
          <label className="field-label" htmlFor="password">Password</label>
          <div className="input-wrap">
            <LockKeyhole size={18} aria-hidden="true" />
            <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a password" value={form.password} onChange={updateField} required />
            <button type="button" className="input-action" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <label className="field-label" htmlFor="skills">Your skills <span className="optional-label">Optional</span></label>
          <input className="text-input" id="skills" name="skills" type="text" placeholder="e.g. Python, SQL, React" value={form.skills} onChange={updateField} />
          <p className="field-hint">Separate skills with commas so peers can find you.</p>
          <label className="field-label" htmlFor="experience_level">Experience level</label>
          <select className="text-input select-input" id="experience_level" name="experience_level" value={form.experience_level} onChange={updateField}>
            {EXPERIENCE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? <><span className="button-spinner" /> Creating account...</> : <>Create account <ArrowRight size={17} /></>}
          </button>
        </form>
      </section>
    </main>
  )
}

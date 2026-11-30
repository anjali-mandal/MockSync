import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  BriefcaseBusiness,
  Check,
  FileText,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { useToast } from '../components/useToast'

const EXPERIENCE_LEVELS = ['Fresher', 'Junior', 'Mid-Level', 'Senior']

function createExperience() {
  return { title: '', company: '', start_date: '', end_date: '', description: '' }
}

function createCertification() {
  return { name: '', issuer: '', issue_date: '', credential_url: '' }
}

function ProfileSection({ icon: Icon, title, action, children }) {
  return (
    <section className="profile-section">
      <header className="profile-section-heading">
        <div className="profile-section-title">
          <span><Icon size={18} /></span>
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      <div className="profile-section-content">{children}</div>
    </section>
  )
}

export default function ProfilePage() {
  const { user } = useAuth()
  const { notify } = useToast()
  const resumeInputRef = useRef(null)
  const [profile, setProfile] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isDeletingResume, setIsDeletingResume] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const response = await api.get('/profiles/me')
        if (!cancelled) setProfile(response.data)
      } catch (requestError) {
        if (!cancelled) setError(getErrorMessage(requestError, 'Could not load your profile.'))
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  const completion = useMemo(() => {
    if (!profile) return 0
    const completed = [
      Boolean(profile.headline?.trim()),
      Boolean(profile.professional_summary?.trim()),
      profile.skills?.length > 0,
      profile.work_experience?.length > 0,
      profile.certifications?.length > 0,
      Boolean(profile.resume_name),
    ].filter(Boolean).length
    return Math.round((completed / 6) * 100)
  }, [profile])

  function updateField(name, value) {
    setProfile((current) => ({ ...current, [name]: value }))
  }

  function updateExperience(index, name, value) {
    setProfile((current) => ({
      ...current,
      work_experience: current.work_experience.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [name]: value } : item
      )),
    }))
  }

  function updateCertification(index, name, value) {
    setProfile((current) => ({
      ...current,
      certifications: current.certifications.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [name]: value } : item
      )),
    }))
  }

  async function saveProfile(event) {
    event.preventDefault()
    const workExperience = profile.work_experience.filter((item) => (
      [item.title, item.company, item.start_date, item.end_date, item.description]
        .some((value) => value.trim())
    ))
    const certifications = profile.certifications.filter((item) => (
      [item.name, item.issuer, item.issue_date, item.credential_url]
        .some((value) => value.trim())
    ))
    if (workExperience.some((item) => !item.title.trim() || !item.company.trim())) {
      const message = 'Add a job title and company to each experience entry, or remove the incomplete entry.'
      setError(message)
      notify(message, 'error')
      return
    }
    if (certifications.some((item) => !item.name.trim())) {
      const message = 'Add a name to each certificate entry, or remove the incomplete entry.'
      setError(message)
      notify(message, 'error')
      return
    }

    setError('')
    setIsSaving(true)
    try {
      const response = await api.put('/profiles/me', {
        ...profile,
        work_experience: workExperience,
        certifications,
      })
      setProfile(response.data)
      notify('Profile saved.')
    } catch (requestError) {
      const message = getErrorMessage(requestError, 'Could not save your profile.')
      setError(message)
      notify(message, 'error')
    } finally {
      setIsSaving(false)
    }
  }

  async function uploadResume(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      notify('Choose a PDF file for your resume.', 'error')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Resume must be 5 MB or smaller.', 'error')
      return
    }

    const formData = new FormData()
    formData.append('file', file)
    setIsUploading(true)
    try {
      const response = await api.post('/profiles/me/resume', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setProfile(response.data)
      notify('Resume uploaded securely.')
    } catch (requestError) {
      notify(getErrorMessage(requestError, 'Could not upload your resume.'), 'error')
    } finally {
      setIsUploading(false)
    }
  }

  async function deleteResume() {
    if (!profile.resume_name || !window.confirm('Remove your saved resume?')) return
    setIsDeletingResume(true)
    try {
      const response = await api.delete('/profiles/me/resume')
      setProfile(response.data)
      notify('Resume removed.')
    } catch (requestError) {
      notify(getErrorMessage(requestError, 'Could not remove your resume.'), 'error')
    } finally {
      setIsDeletingResume(false)
    }
  }

  if (isLoading) {
    return <div className="profile-loading" aria-label="Loading profile"><span className="spinner" /></div>
  }

  if (!profile) {
    return (
      <div className="profile-error" role="alert">
        <h1>Profile unavailable</h1>
        <p>{error || 'Your profile could not be loaded.'}</p>
        <button type="button" className="button button-secondary" onClick={() => window.location.reload()}>Try again</button>
      </div>
    )
  }

  const availableLevels = EXPERIENCE_LEVELS.includes(profile.experience_level)
    ? EXPERIENCE_LEVELS
    : [...EXPERIENCE_LEVELS, profile.experience_level]

  return (
    <div className="profile-page">
      <header className="profile-hero">
        <div className="profile-identity">
          <span className="profile-avatar"><UserRound size={25} /></span>
          <div>
            <span className="eyebrow">YOUR PROFILE</span>
            <h1>{user?.full_name || profile.full_name}</h1>
            <p>{profile.headline || 'Add a headline to introduce yourself.'}</p>
          </div>
        </div>
        <div className="profile-completion">
          <div className="profile-progress-ring" style={{ '--profile-progress': `${completion}%` }}>
            <strong>{completion}%</strong>
          </div>
          <span>Profile complete</span>
        </div>
      </header>

      <div className="profile-privacy-note">
        <ShieldCheck size={17} />
        <span>Your full profile is visible only to your booked partner. Gemini gets recognized skills and experience level only—not your name, resume PDF, employers, or work descriptions.</span>
      </div>

      {error && <div className="inline-alert" role="alert">{error}</div>}

      <form className="profile-form" onSubmit={saveProfile}>
        <ProfileSection icon={UserRound} title="About you">
          <div className="profile-field-grid">
            <label className="profile-field profile-field-full">
              <span>Professional headline</span>
              <input
                className="text-input"
                maxLength={140}
                value={profile.headline}
                onChange={(event) => updateField('headline', event.target.value)}
                placeholder="e.g. Frontend developer focused on React"
              />
            </label>
            <label className="profile-field">
              <span>Experience level</span>
              <select
                className="text-input select-input"
                value={profile.experience_level}
                onChange={(event) => updateField('experience_level', event.target.value)}
              >
                {availableLevels.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
            <label className="profile-field profile-field-full">
              <span>Skills <small>From your resume, separated by commas</small></span>
              <input
                className="text-input"
                value={(profile.skills || []).join(', ')}
                onChange={(event) => updateField('skills', event.target.value.split(',').map((skill) => skill.trim()).filter(Boolean))}
                placeholder="Python, React, SQL"
              />
            </label>
            <label className="profile-field profile-field-full">
              <span>Professional summary</span>
              <textarea
                className="profile-textarea"
                value={profile.professional_summary}
                onChange={(event) => updateField('professional_summary', event.target.value)}
                maxLength={2000}
                rows={4}
                placeholder="A short overview of your experience and what you want to practice."
              />
            </label>
          </div>
        </ProfileSection>

        <ProfileSection
          icon={BriefcaseBusiness}
          title="Experience"
          action={
            <button type="button" className="profile-add-button" onClick={() => updateField('work_experience', [...profile.work_experience, createExperience()])}>
              <Plus size={16} /> Add experience
            </button>
          }
        >
          {profile.work_experience.length ? profile.work_experience.map((item, index) => (
            <article className="profile-entry-card" key={`experience-${index}`}>
              <div className="profile-entry-heading">
                <strong>Position {index + 1}</strong>
                <button
                  type="button"
                  className="profile-remove-button"
                  onClick={() => updateField('work_experience', profile.work_experience.filter((_, itemIndex) => itemIndex !== index))}
                  aria-label={`Remove position ${index + 1}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="profile-field-grid">
                <label className="profile-field">
                  <span>Job title</span>
                  <input className="text-input" value={item.title} onChange={(event) => updateExperience(index, 'title', event.target.value)} maxLength={120} placeholder="Software Engineer" />
                </label>
                <label className="profile-field">
                  <span>Company</span>
                  <input className="text-input" value={item.company} onChange={(event) => updateExperience(index, 'company', event.target.value)} maxLength={120} placeholder="Company name" />
                </label>
                <label className="profile-field">
                  <span>Start date</span>
                  <input className="text-input" value={item.start_date} onChange={(event) => updateExperience(index, 'start_date', event.target.value)} maxLength={40} placeholder="Jan 2023" />
                </label>
                <label className="profile-field">
                  <span>End date</span>
                  <input className="text-input" value={item.end_date} onChange={(event) => updateExperience(index, 'end_date', event.target.value)} maxLength={40} placeholder="Present" />
                </label>
                <label className="profile-field profile-field-full">
                  <span>What did you work on?</span>
                  <textarea className="profile-textarea" value={item.description} onChange={(event) => updateExperience(index, 'description', event.target.value)} maxLength={1200} rows={3} placeholder="Key responsibilities, projects, or impact" />
                </label>
              </div>
            </article>
          )) : (
            <div className="profile-empty-row">Add your work or internship experience to help your partner tailor questions.</div>
          )}
        </ProfileSection>

        <ProfileSection
          icon={Award}
          title="Certificates"
          action={
            <button type="button" className="profile-add-button" onClick={() => updateField('certifications', [...profile.certifications, createCertification()])}>
              <Plus size={16} /> Add certificate
            </button>
          }
        >
          {profile.certifications.length ? profile.certifications.map((item, index) => (
            <article className="profile-entry-card" key={`certification-${index}`}>
              <div className="profile-entry-heading">
                <strong>Certificate {index + 1}</strong>
                <button
                  type="button"
                  className="profile-remove-button"
                  onClick={() => updateField('certifications', profile.certifications.filter((_, itemIndex) => itemIndex !== index))}
                  aria-label={`Remove certificate ${index + 1}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="profile-field-grid">
                <label className="profile-field">
                  <span>Certificate name</span>
                  <input className="text-input" value={item.name} onChange={(event) => updateCertification(index, 'name', event.target.value)} maxLength={160} placeholder="AWS Certified Cloud Practitioner" />
                </label>
                <label className="profile-field">
                  <span>Issuer</span>
                  <input className="text-input" value={item.issuer} onChange={(event) => updateCertification(index, 'issuer', event.target.value)} maxLength={120} placeholder="Issuing organization" />
                </label>
                <label className="profile-field">
                  <span>Issue date</span>
                  <input className="text-input" value={item.issue_date} onChange={(event) => updateCertification(index, 'issue_date', event.target.value)} maxLength={40} placeholder="2024" />
                </label>
                <label className="profile-field">
                  <span>Credential link <small>Optional</small></span>
                  <input className="text-input" type="url" value={item.credential_url} onChange={(event) => updateCertification(index, 'credential_url', event.target.value)} maxLength={500} placeholder="https://..." />
                </label>
              </div>
            </article>
          )) : (
            <div className="profile-empty-row">Add certificates or credentials you want your interview partner to know about.</div>
          )}
        </ProfileSection>

        <section className="profile-resume-card">
          <span className="profile-resume-icon"><FileText size={21} /></span>
          <div className="profile-resume-copy">
            <strong>{profile.resume_name || 'Add your resume'}</strong>
            <span>PDF only · Up to 5 MB · Visible to your interview partner</span>
          </div>
          {profile.resume_name && (
            <button type="button" className="profile-remove-button" onClick={deleteResume} disabled={isDeletingResume} aria-label="Remove resume">
              <Trash2 size={17} />
            </button>
          )}
          <input ref={resumeInputRef} className="sr-only" type="file" accept="application/pdf,.pdf" onChange={uploadResume} />
          <button type="button" className="button button-secondary profile-upload-button" onClick={() => resumeInputRef.current?.click()} disabled={isUploading}>
            {isUploading ? <><span className="button-spinner" /> Uploading</> : <><Upload size={16} /> {profile.resume_name ? 'Replace' : 'Upload PDF'}</>}
          </button>
        </section>

        <footer className="profile-form-footer">
          <span><Check size={15} /> Your profile helps peers prepare relevant questions.</span>
          <button type="submit" className="button button-primary profile-save-button" disabled={isSaving}>
            {isSaving ? <><span className="button-spinner" /> Saving...</> : 'Save profile'}
          </button>
        </footer>
      </form>
    </div>
  )
}

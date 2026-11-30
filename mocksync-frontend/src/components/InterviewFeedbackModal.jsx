import { useEffect, useRef, useState } from 'react'
import { MessageSquareText, Star, X } from 'lucide-react'
import { getErrorMessage } from '../api/client'

function StarRating({ label, value, onChange }) {
  return (
    <fieldset className="rating-field">
      <legend>{label}</legend>
      <div className="rating-stars" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((rating) => (
          <button
            type="button"
            key={rating}
            className={`rating-star${rating <= value ? ' rating-star-selected' : ''}`}
            onClick={() => onChange(rating)}
            aria-label={`${rating} out of 5`}
            aria-pressed={rating <= value}
          >
            <Star size={26} fill={rating <= value ? 'currentColor' : 'none'} />
          </button>
        ))}
        <span className="rating-value">{value ? `${value}/5` : 'Select a rating'}</span>
      </div>
    </fieldset>
  )
}

export default function InterviewFeedbackModal({ roomCode, partnerName, onSubmit, onClose }) {
  const [techScore, setTechScore] = useState(0)
  const [communicationScore, setCommunicationScore] = useState(0)
  const [comments, setComments] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const dialogRef = useRef(null)

  useEffect(() => {
    const previousFocus = document.activeElement
    dialogRef.current?.querySelector('button:not(:disabled)')?.focus()
    return () => {
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = dialogRef.current?.querySelectorAll('button:not(:disabled), textarea:not(:disabled)')
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!techScore || !communicationScore) {
      setError('Please rate both technical skills and communication.')
      return
    }

    setIsSubmitting(true)
    try {
      await onSubmit({
        tech_score: techScore,
        communication_score: communicationScore,
        comments: comments.trim(),
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not submit feedback. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="feedback-modal-backdrop">
      <section ref={dialogRef} className="feedback-modal" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
        <button type="button" className="feedback-close-button" onClick={onClose} disabled={isSubmitting} aria-label="Close feedback">
          <X size={19} />
        </button>
        <span className="feedback-modal-icon"><MessageSquareText size={21} /></span>
        <span className="eyebrow">SESSION COMPLETE</span>
        <h2 id="feedback-title">How was your interview?</h2>
        <p className="feedback-intro">Your feedback helps {partnerName || 'your peer'} grow. Ratings are shared with your interview partner.</p>
        <form className="feedback-form" onSubmit={handleSubmit}>
          <StarRating label="Technical skills" value={techScore} onChange={setTechScore} />
          <StarRating label="Communication" value={communicationScore} onChange={setCommunicationScore} />
          <label className="field-label" htmlFor="feedback-comments">Notes for your peer <span className="optional-label">Optional</span></label>
          <textarea
            className="feedback-comments"
            id="feedback-comments"
            value={comments}
            onChange={(event) => setComments(event.target.value)}
            placeholder="Share a helpful observation or suggestion..."
            maxLength={2000}
            rows={4}
          />
          <span className="feedback-char-count">{comments.length}/2000</span>
          {error && <p className="form-error feedback-error" role="alert">{error}</p>}
          <button className="button button-primary feedback-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? <><span className="button-spinner" /> Submitting...</> : 'Submit feedback'}
          </button>
          <button className="feedback-continue-button" type="button" onClick={onClose} disabled={isSubmitting}>
            Continue interview
          </button>
        </form>
        <span className="feedback-room-code">Room {roomCode}</span>
      </section>
    </div>
  )
}

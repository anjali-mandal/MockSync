import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Award,
  BriefcaseBusiness,
  Code2,
  Download,
  FileText,
  Mic,
  MicOff,
  MessageCircle,
  Send,
  UserRound,
  Video,
  VideoOff,
} from 'lucide-react'

export function PartnerProfilePanel({ profile, isLoading, error, isDownloadingResume, onDownloadResume }) {
  return (
    <section className="room-panel partner-profile-panel">
      <div className="room-section-heading">
        <div>
          <h2>Interview your partner</h2>
          <p>Use their experience to guide your questions</p>
        </div>
        <UserRound size={18} className="chat-heading-icon" />
      </div>
      {isLoading ? (
        <div className="partner-profile-loading"><span className="spinner" /></div>
      ) : error ? (
        <div className="partner-profile-error" role="alert">{error}</div>
      ) : (
        <div className="partner-profile-content">
          <div className="partner-profile-identity">
            <span className="partner-profile-avatar">{profile.full_name?.charAt(0)?.toUpperCase() || 'P'}</span>
            <div>
              <strong>{profile.full_name}</strong>
              <span>{profile.headline || profile.experience_level}</span>
            </div>
          </div>
          {profile.professional_summary && <p className="partner-profile-summary">{profile.professional_summary}</p>}
          {profile.skills?.length > 0 && (
            <div className="partner-profile-block">
              <strong><Code2 size={14} /> Skills</strong>
              <div className="partner-profile-skills">
                {profile.skills.map((skill) => <span className="skill-tag" key={skill}>{skill}</span>)}
              </div>
            </div>
          )}
          {profile.work_experience?.length > 0 && (
            <div className="partner-profile-block">
              <strong><BriefcaseBusiness size={14} /> Experience</strong>
              <div className="partner-profile-list">
                {profile.work_experience.map((item, index) => (
                  <article key={`${item.company}-${item.title}-${index}`}>
                    <b>{item.title}</b>
                    <span>{item.company}{item.start_date ? ` · ${item.start_date}` : ''}{item.end_date ? ` – ${item.end_date}` : ''}</span>
                    {item.description && <p>{item.description}</p>}
                  </article>
                ))}
              </div>
            </div>
          )}
          {profile.certifications?.length > 0 && (
            <div className="partner-profile-block">
              <strong><Award size={14} /> Certificates</strong>
              <div className="partner-profile-list">
                {profile.certifications.map((item, index) => (
                  <article key={`${item.name}-${index}`}>
                    <b>{item.name}</b>
                    {(item.issuer || item.issue_date) && <span>{[item.issuer, item.issue_date].filter(Boolean).join(' · ')}</span>}
                  </article>
                ))}
              </div>
            </div>
          )}
          {profile.resume_name && (
            <button type="button" className="partner-resume-button" onClick={onDownloadResume} disabled={isDownloadingResume}>
              {isDownloadingResume ? <span className="button-spinner" /> : <Download size={15} />}
              <FileText size={15} /> {isDownloadingResume ? 'Preparing resume…' : 'View resume'}
            </button>
          )}
          {!profile.professional_summary && !profile.skills?.length && !profile.work_experience?.length && !profile.certifications?.length && !profile.resume_name && (
            <p className="partner-profile-empty">Your partner has not added profile details yet.</p>
          )}
        </div>
      )}
    </section>
  )
}

export function VideoPanel({
  localVideoRef,
  partnerVideoRef,
  localStream,
  partnerStream,
  userName,
  partnerName,
  isMuted,
  isVideoEnabled,
  callStatus,
  socketStatus,
  onToggleMute,
  onToggleVideo,
  onStartCall,
  isStartingCall,
  canStartCall,
}) {
  const isCallRunning = callStatus === 'connecting' || callStatus === 'connected'

  return (
    <section className="room-panel video-panel" aria-label="Video call">
      <div className="room-section-heading">
        <div>
          <h2>Video call</h2>
          <p>{socketStatus === 'connected' ? 'Room connected' : 'Connect to start'}</p>
        </div>
        <span className={`call-state ${isCallRunning ? `call-state-${callStatus}` : ''}`}>
          <span /> {callStatus === 'connected' ? 'In call' : callStatus === 'connecting' ? 'Connecting' : 'Not started'}
        </span>
      </div>

      <div className="video-grid">
        <div className="video-tile">
          {localStream ? (
            <video ref={localVideoRef} autoPlay playsInline muted className={!isVideoEnabled ? 'video-hidden' : ''} />
          ) : (
            <div className="video-placeholder">
              <span className="video-avatar">{userName?.charAt(0)?.toUpperCase() || 'Y'}</span>
              <span>Camera is off</span>
            </div>
          )}
          {localStream && !isVideoEnabled && (
            <div className="video-off-overlay"><VideoOff size={20} /><span>Camera off</span></div>
          )}
          <span className="video-name-tag">You · {userName || 'Candidate'}</span>
          {isMuted && <span className="video-muted-tag">Muted</span>}
        </div>
        <div className="video-tile">
          {partnerStream ? (
            <video ref={partnerVideoRef} autoPlay playsInline />
          ) : (
            <div className="video-placeholder">
              <span className="video-avatar partner-avatar">{partnerName?.charAt(0)?.toUpperCase() || 'P'}</span>
              <span>Waiting for your peer</span>
            </div>
          )}
          <span className="video-name-tag">{partnerName || 'Interview partner'}</span>
        </div>
      </div>

      <div className="call-controls">
        <button type="button" className={`call-control${isMuted ? ' control-active' : ''}`} onClick={onToggleMute} disabled={!localStream} aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'} title={isMuted ? 'Unmute microphone' : 'Mute microphone'}>
          {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
          <span>{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>
        <button type="button" className={`call-control${!isVideoEnabled ? ' control-active' : ''}`} onClick={onToggleVideo} disabled={!localStream} aria-label={isVideoEnabled ? 'Turn camera off' : 'Turn camera on'} title={isVideoEnabled ? 'Turn camera off' : 'Turn camera on'}>
          {isVideoEnabled ? <Video size={18} /> : <VideoOff size={18} />}
          <span>{isVideoEnabled ? 'Camera' : 'Video off'}</span>
        </button>
        <button type="button" className="button button-primary start-call-button" onClick={onStartCall} disabled={!canStartCall || isStartingCall || isCallRunning}>
          {isStartingCall ? <><span className="button-spinner" /> Starting...</> : isCallRunning ? <><Check size={16} /> {callStatus === 'connected' ? 'Call connected' : 'Calling...'}</> : <><Video size={16} /> Start call</>}
        </button>
      </div>
    </section>
  )
}

export function QuestionPanel({ questions }) {
  return (
    <section className="room-panel question-panel">
      <div className="room-section-heading">
        <div>
          <h2>Interviewer questions</h2>
          <p>Tailored to your partner’s skills</p>
        </div>
        <span className="question-count">{questions.length}</span>
      </div>
      {questions.length ? (
        <div className="question-list">
          {questions.map((question, index) => (
            <article className="question-card" key={question.id}>
              <div className="question-card-meta">
                <span>Question {index + 1}</span>
                <span className={`difficulty difficulty-${String(question.difficulty || '').toLowerCase()}`}>{question.difficulty}</span>
              </div>
              <h3>{question.title}</h3>
              <p>{question.description}</p>
            </article>
          ))}
        </div>
      ) : (
        <div className="room-empty-state">
          <Code2 size={20} />
          <p>No questions were assigned to this session.</p>
        </div>
      )}
    </section>
  )
}

function formatMessageTime(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

export function ChatPanel({ messages, isConnected, onSend }) {
  const [text, setText] = useState('')
  const scrollRef = useRef(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages])

  function handleSubmit(event) {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || !isConnected) return
    onSend(trimmed)
    setText('')
  }

  return (
    <section className="room-panel chat-panel">
      <div className="room-section-heading">
        <div>
          <h2>Live chat</h2>
          <p>{isConnected ? 'Live with your peer' : 'Connect to chat'}</p>
        </div>
        <MessageCircle size={17} className="chat-heading-icon" />
      </div>
      <div className="chat-messages" ref={scrollRef} aria-live="polite">
        {messages.length ? messages.map((message) => (
          <article className={`chat-message${message.isMine ? ' chat-message-mine' : ''}`} key={message.id}>
            <div className="chat-message-meta">
              <strong>{message.isMine ? 'You' : message.sender_name || 'Peer'}</strong>
              <time>{formatMessageTime(message.created_at)}</time>
            </div>
            <p>{message.text}</p>
          </article>
        )) : (
          <div className="chat-empty">
            <MessageCircle size={19} />
            <p>Say hello to start the conversation.</p>
          </div>
        )}
      </div>
      <form className="chat-composer" onSubmit={handleSubmit}>
        <input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={isConnected ? 'Write a message...' : 'Room connection required'}
          aria-label="Chat message"
          maxLength={2000}
          disabled={!isConnected}
        />
        <button type="submit" className="chat-send-button" disabled={!isConnected || !text.trim()} aria-label="Send message" title="Send message">
          <Send size={17} />
        </button>
      </form>
    </section>
  )
}

const LANGUAGES = [
  { value: 'python', label: 'Python' },
  { value: 'sql', label: 'SQL' },
  { value: 'javascript', label: 'JavaScript' },
]

export function CollaborativeEditor({ language, code, isConnected, onLanguageChange, onCodeChange }) {
  const gutterRef = useRef(null)

  function syncGutterScroll(event) {
    if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop
  }

  function handleEditorKeyDown(event) {
    if (event.key !== 'Tab') return
    event.preventDefault()
    const textarea = event.currentTarget
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const nextCode = `${code.slice(0, start)}    ${code.slice(end)}`
    onCodeChange(nextCode)
    window.requestAnimationFrame(() => {
      textarea.selectionStart = start + 4
      textarea.selectionEnd = start + 4
    })
  }

  return (
    <section className="room-panel editor-panel">
      <header className="editor-toolbar">
        <div className="editor-title">
          <span className="editor-icon"><Code2 size={17} /></span>
          <div>
            <h2>Collaborative editor</h2>
            <span>{isConnected ? 'Live sync' : 'Waiting for connection'}</span>
          </div>
        </div>
        <label className="language-select-label">
          <span className="sr-only">Programming language</span>
          <select value={language} onChange={(event) => onLanguageChange(event.target.value)}>
            {LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
      </header>
      <div className="editor-body">
        <div className="editor-gutter" ref={gutterRef} aria-hidden="true">
          {Array.from({ length: Math.max(1, code.split('\n').length) }, (_, index) => <span key={index}>{index + 1}</span>)}
        </div>
        <textarea
          className="code-textarea"
          value={code}
          onChange={(event) => onCodeChange(event.target.value)}
          onKeyDown={handleEditorKeyDown}
          onScroll={syncGutterScroll}
          placeholder={`Write ${LANGUAGES.find((item) => item.value === language)?.label || 'code'} here...`}
          spellCheck="false"
          aria-label="Collaborative code editor"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
        />
      </div>
      <footer className="editor-footer">
        <span><span className={`sync-dot${isConnected ? ' sync-dot-connected' : ''}`} /> {isConnected ? 'Live sync on' : 'Waiting for connection'}</span>
        <span>{code.length} characters</span>
      </footer>
    </section>
  )
}

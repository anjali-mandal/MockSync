import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clipboard,
  Clock3,
  Flame,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import { useToast } from '../components/useToast'

const TABS = [
  { id: 'browse', label: 'Find a partner', icon: UsersRound },
  { id: 'create', label: 'Create a slot', icon: CalendarClock },
]

function formatSlotDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function formatSlotTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function SlotResult({ result, onCopyInvite }) {
  if (!result) return null

  return (
    <div className={`slot-result ${result.matched ? 'slot-result-matched' : 'slot-result-open'}`} role="status">
      <span className="slot-result-icon">
        {result.matched ? <Check size={18} /> : <Clock3 size={18} />}
      </span>
      <div>
        <h3>{result.matched ? 'You’re matched!' : 'Your slot is open'}</h3>
        <p>{result.message || (result.matched ? 'Your interview is scheduled.' : 'Your slot is open and waiting for another peer.')}</p>
        {result.matched && result.room_code && (
          <div className="matched-room-actions">
            <div className="room-code-chip">
              Room code <strong>{result.room_code}</strong>
              {result.partner_name && <span>with {result.partner_name}</span>}
            </div>
            <Link className="button button-small button-primary" to={`/room/${encodeURIComponent(result.room_code)}`}>
              Join room <ArrowRight size={14} />
            </Link>
          </div>
        )}
        {!result.matched && result.slot && onCopyInvite && (
          <button className="button button-secondary copy-slot-button" type="button" onClick={() => onCopyInvite(result.slot)}>
            <Clipboard size={14} /> Copy details to share
          </button>
        )}
      </div>
    </div>
  )
}

function PeerCard({ peer, isBooking, isBookingDisabled, onBook }) {
  return (
    <article className="peer-card">
      <div className="peer-card-top">
        <span className="peer-large-avatar">{peer.peer_name?.charAt(0)?.toUpperCase() || 'P'}</span>
        <div className="peer-card-identity">
          <h3>{peer.peer_name}</h3>
          <span>{peer.experience_level || 'Experience level not listed'}</span>
        </div>
        <span className="reliability-badge"><ShieldCheck size={14} /> {peer.reliability_score ?? '—'}</span>
      </div>
      <div className="peer-card-meta">
        <span><CalendarClock size={15} /> {formatSlotDate(peer.slot_time)}</span>
        <span><Clock3 size={15} /> {formatSlotTime(peer.slot_time)}</span>
        <span className="peer-streak"><Flame size={14} /> {peer.current_streak ?? 0} day streak</span>
      </div>
      <div className="peer-card-topic">
        <span>Interview topic</span>
        <strong>{peer.topic}</strong>
      </div>
      {peer.skills?.length > 0 && (
        <div className="peer-skills" aria-label="Peer skills">
          {peer.skills.map((skill) => <span className="skill-tag" key={skill}>{skill}</span>)}
        </div>
      )}
      <button
        type="button"
        className="button button-primary peer-book-button"
        onClick={() => onBook(peer)}
        disabled={isBookingDisabled}
      >
        {isBooking ? <><span className="button-spinner" /> Scheduling...</> : <>Schedule with peer <ArrowRight size={16} /></>}
      </button>
    </article>
  )
}

function MySlots({ slots, sessions, isLoading, error, sessionsError, onRefresh, onCopySlot }) {
  return (
    <aside className="panel my-slots-panel">
      <div className="section-heading">
        <div className="section-title"><CalendarClock size={18} /><h2>Your slots</h2></div>
        <button className="icon-button refresh-slots" type="button" onClick={onRefresh} disabled={isLoading} aria-label="Refresh your slots" title="Refresh">
          <RefreshCw size={15} className={isLoading ? 'refresh-spinning' : ''} />
        </button>
      </div>
      {error && <div className="my-slots-error" role="alert">{error}</div>}
      {sessionsError && <div className="my-slots-error" role="alert">{sessionsError}</div>}
      {isLoading ? (
        <div className="my-slots-loading"><span className="spinner" /></div>
      ) : slots.length ? (
        <ul className="my-slots-list">
          {slots.map((slot) => {
            const status = String(slot.status || 'OPEN').toUpperCase()
            const isMatched = status === 'MATCHED'
            const slotTime = new Date(slot.slot_time).getTime()
            const session = isMatched
              ? sessions.find((item) => (
                item.topic?.toLowerCase() === slot.topic?.toLowerCase()
                && new Date(item.scheduled_time).getTime() === slotTime
              ))
              : null
            return (
              <li className="my-slot-item" key={slot.id}>
                <div className="my-slot-icon"><CalendarClock size={16} /></div>
                <div className="my-slot-copy">
                  <strong>{slot.topic}</strong>
                  <span>{formatSlotDate(slot.slot_time)} · {formatSlotTime(slot.slot_time)}</span>
                  <small className={`my-slot-status${isMatched ? ' status-matched' : ''}`}>
                    {isMatched
                      ? session?.partner_name ? `Matched with ${session.partner_name}` : 'Matched · refreshing details'
                      : status === 'OPEN' ? 'Waiting for a peer' : status.toLowerCase()}
                  </small>
                  {session?.room_code && (
                    <Link className="button button-small button-primary my-slot-join" to={`/room/${encodeURIComponent(session.room_code)}`}>
                      Join interview <ArrowRight size={13} />
                    </Link>
                  )}
                  {status === 'OPEN' && (
                    <button className="my-slot-copy-button" type="button" onClick={() => onCopySlot(slot)}>
                      <Clipboard size={12} /> Copy details to share
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="my-slots-empty">
          <span className="empty-icon"><CalendarClock size={19} /></span>
          <h3>No slots yet</h3>
          <p>Create a slot and it will show up here.</p>
        </div>
      )}
    </aside>
  )
}

export default function SchedulePage() {
  const { notify } = useToast()
  const [activeTab, setActiveTab] = useState('browse')
  const [topicFilter, setTopicFilter] = useState('')
  const [appliedTopic, setAppliedTopic] = useState('')
  const [peers, setPeers] = useState([])
  const [isLoadingPeers, setIsLoadingPeers] = useState(true)
  const [isRefreshingPeers, setIsRefreshingPeers] = useState(false)
  const [peersError, setPeersError] = useState('')
  const [slots, setSlots] = useState([])
  const [sessions, setSessions] = useState([])
  const [isLoadingMySlots, setIsLoadingMySlots] = useState(true)
  const [mySlotsError, setMySlotsError] = useState('')
  const [sessionsError, setSessionsError] = useState('')
  const [bookingSlotId, setBookingSlotId] = useState(null)
  const [isCreatingSlot, setIsCreatingSlot] = useState(false)
  const [bookingResult, setBookingResult] = useState(null)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({ topic: '', slot_time: '' })

  const loadPeers = useCallback(async (topic = '', { silent = false } = {}) => {
    if (silent) setIsRefreshingPeers(true)
    else setIsLoadingPeers(true)
    setPeersError('')
    try {
      const response = await api.get('/slots/available', {
        params: topic ? { topic } : undefined,
      })
      setPeers(Array.isArray(response.data) ? response.data : [])
      setAppliedTopic(topic)
    } catch (requestError) {
      setPeersError(getErrorMessage(requestError, 'Could not load available peers.'))
    } finally {
      if (silent) setIsRefreshingPeers(false)
      else setIsLoadingPeers(false)
    }
  }, [])

  const loadMySlots = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoadingMySlots(true)
    setMySlotsError('')
    setSessionsError('')
    const [slotsResult, sessionsResult] = await Promise.allSettled([
      api.get('/slots/my'),
      api.get('/sessions/my'),
    ])
    if (slotsResult.status === 'fulfilled') {
      setSlots(Array.isArray(slotsResult.value.data) ? slotsResult.value.data : [])
    } else {
      setMySlotsError(getErrorMessage(slotsResult.reason, 'Could not load your slots.'))
    }
    if (sessionsResult.status === 'fulfilled') {
      setSessions(Array.isArray(sessionsResult.value.data) ? sessionsResult.value.data : [])
    } else {
      setSessionsError(getErrorMessage(sessionsResult.reason, 'Could not load your interview details.'))
    }
    if (!silent) setIsLoadingMySlots(false)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPeers()
      loadMySlots()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadPeers, loadMySlots])

  useEffect(() => {
    const interval = window.setInterval(() => {
      loadPeers(appliedTopic, { silent: true })
      loadMySlots({ silent: true })
    }, 30000)
    return () => window.clearInterval(interval)
  }, [appliedTopic, loadPeers, loadMySlots])

  async function handleBrowse(event) {
    event.preventDefault()
    setBookingResult(null)
    await loadPeers(topicFilter.trim())
  }

  async function handleBookPeer(peer) {
    setBookingSlotId(peer.slot_id)
    setBookingResult(null)
    try {
      const response = await api.post(`/slots/book-with/${encodeURIComponent(peer.slot_id)}`)
      setBookingResult(response.data)
      notify(response.data.message || 'Interview scheduled successfully.')
      await Promise.all([
        loadMySlots({ silent: true }),
        loadPeers(appliedTopic, { silent: true }),
      ])
    } catch (requestError) {
      notify(getErrorMessage(requestError, 'Could not schedule with this peer.'), 'error')
    } finally {
      setBookingSlotId(null)
    }
  }

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setFormError('')
    setBookingResult(null)
  }

  async function handleCreateSlot(event) {
    event.preventDefault()
    setFormError('')
    setBookingResult(null)

    const topic = form.topic.trim()
    const slotDate = new Date(form.slot_time)
    if (!topic) {
      setFormError('Enter an interview topic to continue.')
      return
    }
    if (!form.slot_time || Number.isNaN(slotDate.getTime())) {
      setFormError('Choose a valid date and time.')
      return
    }
    if (slotDate.getTime() <= Date.now()) {
      setFormError('Choose a time in the future.')
      return
    }

    setIsCreatingSlot(true)
    try {
      const response = await api.post('/slots', {
        topic,
        slot_time: slotDate.toISOString(),
      })
      setBookingResult(response.data)
      notify(response.data.message || (response.data.matched ? 'You’re matched!' : 'Your slot is open.'))
      await Promise.all([
        loadMySlots({ silent: true }),
        loadPeers(appliedTopic, { silent: true }),
      ])
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not create your slot. Please try again.'))
    } finally {
      setIsCreatingSlot(false)
    }
  }

  async function copySlotDetails(slot) {
    const formattedDate = formatSlotDate(slot.slot_time)
    const formattedTime = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(new Date(slot.slot_time))
    const invite = [
      'InterviewArena interview practice slot',
      `Topic: ${slot.topic}`,
      `Time: ${formattedDate}, ${formattedTime}`,
      `To book: Open Schedule > Browse & choose peer, search for "${slot.topic}", then book this slot.`,
    ].join('\n')

    try {
      await navigator.clipboard.writeText(invite)
      notify('Slot details copied. Share them with a practice partner.')
    } catch (error) {
      notify(getErrorMessage(error, 'Could not copy the slot details.'), 'error')
    }
  }

  return (
    <div className="schedule-page">
      <header className="schedule-heading">
        <div>
          <span className="eyebrow">SCHEDULE</span>
          <h1>Find a practice partner.</h1>
          <p>Choose a peer or post a time.</p>
        </div>
      </header>

      <div className="schedule-tabs" role="tablist" aria-label="Schedule options">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            id={`schedule-tab-${id}`}
            key={id}
            className={`schedule-tab${activeTab === id ? ' selected' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            aria-controls={`schedule-panel-${id}`}
            onClick={() => {
              setActiveTab(id)
              setBookingResult(null)
            }}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </div>

      <div className="schedule-layout">
        <section
          className="panel schedule-main-panel"
          id={`schedule-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`schedule-tab-${activeTab}`}
        >
          {activeTab === 'browse' ? (
            <div className="browse-content">
              <div className="schedule-panel-heading">
                <div>
                  <h2>Available partners</h2>
                  <p>Choose an open time posted by another user.</p>
                </div>
              </div>
              <form className="peer-filter-form" onSubmit={handleBrowse}>
                <div className="filter-input-wrap">
                  <Search size={17} />
                  <input
                    type="search"
                    value={topicFilter}
                    onChange={(event) => setTopicFilter(event.target.value)}
                    placeholder="Filter by topic"
                    aria-label="Filter available peers by topic"
                  />
                </div>
                <button className="button button-secondary" type="submit" disabled={isLoadingPeers}>
                  {isLoadingPeers ? 'Searching...' : 'Search'}
                </button>
                <button className="refresh-peers-button" type="button" onClick={() => loadPeers(appliedTopic)} disabled={isLoadingPeers || isRefreshingPeers} aria-label="Refresh available peers">
                  <RefreshCw size={15} className={isRefreshingPeers ? 'refresh-spinning' : ''} />
                </button>
                {appliedTopic && (
                  <button
                    className="clear-filter-button"
                    type="button"
                    onClick={() => {
                      setTopicFilter('')
                      loadPeers('')
                    }}
                  >
                    Clear filter
                  </button>
                )}
              </form>

              {bookingResult && <SlotResult result={bookingResult} />}
              {peersError && <div className="inline-alert schedule-alert" role="alert">{peersError}</div>}
              {!isLoadingPeers && !peersError && peers.length > 0 && (
                <div className="peer-results-status">
                  {peers.length} {peers.length === 1 ? 'open time' : 'open times'}
                </div>
              )}
              {isLoadingPeers ? (
                <div className="peer-card-grid" aria-label="Loading available peers">
                  {[1, 2].map((item) => <div className="peer-card-skeleton" key={item}><span /><i /><i /><i /></div>)}
                </div>
              ) : peers.length ? (
                <div className="peer-card-grid">
                  {peers.map((peer) => (
                    <PeerCard
                      key={peer.slot_id}
                      peer={peer}
                      isBooking={bookingSlotId === peer.slot_id}
                      isBookingDisabled={bookingSlotId !== null}
                      onBook={handleBookPeer}
                    />
                  ))}
                </div>
              ) : !peersError ? (
                <div className="empty-state schedule-empty">
                  <span className="empty-icon"><UsersRound size={20} /></span>
                  <h3>{appliedTopic ? `No ${appliedTopic} times available right now` : 'No partners available right now'}</h3>
                  <p>
                    {slots.some((slot) => (
                      String(slot.status).toUpperCase() === 'OPEN'
                      && (!appliedTopic || slot.topic?.toLowerCase() === appliedTopic.toLowerCase())
                    ))
                      ? 'Your own time is on the right. Ask a peer to search this topic and book it.'
                      : 'Try another topic, or create a slot so a peer can book you.'}
                  </p>
                  <button className="text-button browse-create-link" type="button" onClick={() => setActiveTab('create')}>
                    Create a slot <ArrowRight size={14} />
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="create-content">
              <div className="schedule-panel-heading">
                <div>
                  <h2>Post a practice time</h2>
                  <p>Peers can book the topic and time you choose.</p>
                </div>
              </div>
              {bookingResult && <SlotResult result={bookingResult} onCopyInvite={copySlotDetails} />}
              <form className="create-slot-form" onSubmit={handleCreateSlot}>
                <label className="field-label" htmlFor="slot-topic">Interview topic</label>
                <input
                  className="text-input"
                  id="slot-topic"
                  name="topic"
                  type="text"
                  maxLength={50}
                  placeholder="e.g. Data structures, Python, SQL"
                  value={form.topic}
                  onChange={updateForm}
                  required
                />
                <p className="field-hint">Use a topic your peer can search for.</p>

                <label className="field-label" htmlFor="slot-time">Date and time</label>
                <input
                  className="text-input datetime-input"
                  id="slot-time"
                  name="slot_time"
                  type="datetime-local"
                  value={form.slot_time}
                  onChange={updateForm}
                  required
                />
                <p className="field-hint">Shown in your local time.</p>

                {formError && <p className="form-error schedule-form-error" role="alert">{formError}</p>}
                <button className="button button-primary create-slot-button" type="submit" disabled={isCreatingSlot}>
                  {isCreatingSlot ? <><span className="button-spinner" /> Posting...</> : <>Post this time <ArrowRight size={16} /></>}
                </button>
              </form>
              <div className="auto-match-note">
                <UserRound size={17} />
                <p>A peer can book this slot. Auto-match needs the same topic and exact time.</p>
              </div>
            </div>
          )}
        </section>

        <MySlots
          slots={slots}
          sessions={sessions}
          isLoading={isLoadingMySlots}
          error={mySlotsError}
          sessionsError={sessionsError}
          onRefresh={() => loadMySlots()}
          onCopySlot={copySlotDetails}
        />
      </div>
    </div>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Flame,
  MessageSquareText,
  PhoneCall,
  ShieldCheck,
  Star,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { useToast } from '../components/useToast'

function formatDate(value, options = { weekday: 'short', month: 'short', day: 'numeric' }) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Time to be confirmed'
    : new Intl.DateTimeFormat(undefined, options).format(date)
}

function formatTime(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

function StatCard({ icon: Icon, label, value, tone }) {
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={19} strokeWidth={1.9} /></div>
      <div className="stat-copy">
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </article>
  )
}

function SectionHeading({ icon: Icon, title, action }) {
  return (
    <div className="section-heading">
      <div className="section-title"><Icon size={18} /><h2>{title}</h2></div>
      {action}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="dashboard-skeleton" aria-label="Loading dashboard">
      <div className="skeleton skeleton-heading" />
      <div className="skeleton-stat-grid">{[1, 2, 3, 4].map((item) => <div className="skeleton skeleton-stat" key={item} />)}</div>
      <div className="skeleton-panel-grid"><div className="skeleton skeleton-panel" /><div className="skeleton skeleton-panel" /></div>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const { notify } = useToast()
  const [data, setData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [reportingId, setReportingId] = useState(null)
  const [now, setNow] = useState(null)
  const [activeCalls, setActiveCalls] = useState([])
  const [activeCallsError, setActiveCallsError] = useState('')

  const loadDashboard = useCallback(async () => {
    setError('')
    try {
      const [statsResponse, sessionsResponse, feedbackResponse, leaderboardResponse] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/sessions/my'),
        api.get('/feedback/received'),
        api.get('/dashboard/leaderboard'),
      ])
      setData({
        stats: statsResponse.data,
        sessions: Array.isArray(sessionsResponse.data) ? sessionsResponse.data : [],
        feedback: Array.isArray(feedbackResponse.data) ? feedbackResponse.data : [],
        leaderboard: Array.isArray(leaderboardResponse.data) ? leaderboardResponse.data : [],
      })
      setNow(Date.now())
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'We could not load your dashboard.'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => loadDashboard(), 0)
    return () => window.clearTimeout(timer)
  }, [loadDashboard])

  useEffect(() => {
    let cancelled = false
    let isChecking = false

    async function checkActiveCalls() {
      if (isChecking) return
      isChecking = true
      try {
        const response = await api.get('/sessions/active-calls')
        if (!cancelled) {
          setActiveCalls(Array.isArray(response.data) ? response.data : [])
          setActiveCallsError('')
        }
      } catch (requestError) {
        if (!cancelled) {
          setActiveCallsError(getErrorMessage(requestError, 'Could not check for a waiting call.'))
        }
      } finally {
        isChecking = false
      }
    }

    checkActiveCalls()
    const interval = window.setInterval(checkActiveCalls, 3000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  const upcomingSessions = useMemo(() => {
    if (!data || now === null) return []
    return data.sessions
      .filter((session) => {
        const time = new Date(session.scheduled_time).getTime()
        const status = String(session.status || '').toLowerCase()
        return Number.isFinite(time) && time >= now && !['completed', 'cancelled', 'canceled'].includes(status)
      })
      .sort((a, b) => new Date(a.scheduled_time) - new Date(b.scheduled_time))
  }, [data, now])

  async function reportNoShow(session) {
    if (!session.room_code || !window.confirm(`Report ${session.partner_name || 'your partner'} as a no-show?`)) return
    setReportingId(session.id)
    try {
      await api.post(`/feedback/${encodeURIComponent(session.room_code)}/no-show`)
      notify('No-show report submitted.')
      await loadDashboard()
    } catch (requestError) {
      notify(getErrorMessage(requestError, 'Could not submit the no-show report.'), 'error')
    } finally {
      setReportingId(null)
    }
  }

  if (isLoading) return <DashboardSkeleton />

  if (error && !data) {
    return (
      <div className="dashboard-error" role="alert">
        <div>
          <h1>We couldn’t load your dashboard</h1>
          <p>{error}</p>
        </div>
        <button type="button" className="button button-secondary" onClick={() => { setIsLoading(true); loadDashboard() }}>Try again</button>
      </div>
    )
  }

  const stats = data?.stats || {}
  const displayName = stats.user_name || user?.full_name || 'there'
  const reliability = stats.reliability_score

  return (
    <div className="dashboard">
      <section className="welcome-row">
        <div>
          <span className="eyebrow">YOUR DASHBOARD</span>
          <h1>Welcome back, {displayName.split(' ')[0]}.</h1>
        </div>
        <div className="trust-badges">
          <span className="trust-pill streak-pill"><Flame size={16} fill="currentColor" /> {stats.current_streak ?? user?.current_streak ?? 0} day streak</span>
          <span className="trust-pill"><ShieldCheck size={16} /> Reliability {reliability ?? '—'}</span>
        </div>
      </section>

      {error && <div className="inline-alert" role="alert">{error}</div>}
      {activeCallsError && <div className="inline-alert" role="alert">{activeCallsError}</div>}

      {activeCalls.map((call) => (
        <section className="dashboard-call-alert" key={call.room_code} role="status" aria-live="polite">
          <span className="incoming-call-icon"><PhoneCall size={18} /></span>
          <div className="dashboard-call-copy">
            <strong>{call.caller_name} is waiting for you</strong>
            <span>{call.topic} interview · Your partner is connected</span>
          </div>
          <Link className="button button-primary dashboard-call-button" to={`/room/${encodeURIComponent(call.room_code)}`}>
            Join call
          </Link>
        </section>
      ))}

      <section className="stats-grid" aria-label="Your interview stats">
        <StatCard icon={CheckCircle2} label="Completed" value={stats.completed_interviews ?? '—'} tone="stat-indigo" />
        <StatCard icon={CalendarClock} label="Upcoming" value={stats.upcoming_interviews ?? upcomingSessions.length} tone="stat-blue" />
        <StatCard icon={Award} label="Technical" value={stats.average_tech_score == null ? '—' : `${Number(stats.average_tech_score).toFixed(1)}/5`} tone="stat-emerald" />
        <StatCard icon={MessageSquareText} label="Communication" value={stats.average_communication_score == null ? '—' : `${Number(stats.average_communication_score).toFixed(1)}/5`} tone="stat-violet" />
      </section>

      <div className="dashboard-columns">
        <div className="dashboard-main-column">
          <section className="panel">
            <SectionHeading icon={CalendarClock} title="Upcoming interviews" action={<span className="section-count">{upcomingSessions.length}</span>} />
            {upcomingSessions.length ? (
              <div className="interview-list">
                {upcomingSessions.map((session) => (
                  <article className="interview-item" key={session.id}>
                    <div className="date-tile">
                      <strong>{formatDate(session.scheduled_time, { day: '2-digit' })}</strong>
                      <span>{formatDate(session.scheduled_time, { month: 'short' })}</span>
                    </div>
                    <div className="interview-details">
                      <h3>{session.topic || 'Technical interview'}</h3>
                      <p>with {session.partner_name || 'Peer'} <span className="detail-dot">·</span> <Clock3 size={13} /> {formatTime(session.scheduled_time)}</p>
                    </div>
                    <div className="interview-actions">
                      {session.room_code && (
                        <Link className="button button-small button-primary" to={`/room/${encodeURIComponent(session.room_code)}`}>
                          Join room <ArrowUpRight size={15} />
                        </Link>
                      )}
                      <button className="text-button no-show-button" type="button" disabled={reportingId === session.id || !session.room_code} onClick={() => reportNoShow(session)}>
                        {reportingId === session.id ? 'Reporting…' : 'Report no-show'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon"><CalendarClock size={20} /></span>
                <h3>No upcoming interviews</h3>
                <p>Your scheduled practice sessions will appear here.</p>
              </div>
            )}
          </section>

          <section className="panel">
            <SectionHeading icon={Star} title="Recent feedback" action={<span className="section-count">{data?.feedback.length || 0}</span>} />
            {data?.feedback.length ? (
              <div className="feedback-list">
                {data.feedback.slice(0, 4).map((feedback) => (
                  <article className="feedback-item" key={feedback.id}>
                    <div className="feedback-avatar"><MessageSquareText size={17} /></div>
                    <div className="feedback-copy">
                      <div className="feedback-title-row">
                        <h3>Interview feedback</h3>
                        <time>{formatDate(feedback.created_at, { month: 'short', day: 'numeric' })}</time>
                      </div>
                      <p>{feedback.comments || 'No written comments were added.'}</p>
                      <div className="score-chips">
                        <span>Technical <strong>{feedback.tech_score}/5</strong></span>
                        <span>Communication <strong>{feedback.communication_score}/5</strong></span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state compact-empty">
                <span className="empty-icon"><Star size={20} /></span>
                <h3>Feedback appears after a session</h3>
                <p>Peer scorecards will give you actionable ways to improve.</p>
              </div>
            )}
          </section>
        </div>

        <aside className="panel leaderboard-panel">
          <SectionHeading icon={UsersRound} title="Top peers" action={<span className="leaderboard-caption">This community</span>} />
          {data?.leaderboard.length ? (
            <ol className="leaderboard-list">
              {data.leaderboard.slice(0, 8).map((peer) => (
                <li className="leaderboard-row" key={`${peer.rank}-${peer.full_name}`}>
                  <span className={`rank rank-${peer.rank}`}>{peer.rank}</span>
                  <span className="peer-avatar">{peer.full_name?.charAt(0)?.toUpperCase() || 'P'}</span>
                  <span className="peer-info">
                    <strong>{peer.full_name}</strong>
                    <span>{peer.experience_level || 'Peer'} <span className="detail-dot">·</span> <Flame size={12} /> {peer.current_streak ?? 0}</span>
                  </span>
                  <span className="peer-score"><ShieldCheck size={14} /> {peer.reliability_score ?? '—'}</span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty-state compact-empty">
              <span className="empty-icon"><UsersRound size={20} /></span>
              <h3>No rankings yet</h3>
              <p>Leaderboard results will show as peers join.</p>
            </div>
          )}
          <div className="leaderboard-note"><ShieldCheck size={15} /> Reliability reflects attendance and consistency.</div>
        </aside>
      </div>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { AudioLines } from 'lucide-react'

export default function Brand({ to = '/' }) {
  return (
    <Link className="brand" to={to} aria-label="InterviewArena home">
      <span className="brand-mark"><AudioLines size={19} strokeWidth={2.2} /></span>
      <span>InterviewArena</span>
    </Link>
  )
}

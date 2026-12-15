import {
  AlarmClock,
  CheckCircle2,
  Clock,
  MessageSquare,
  Mic,
  PauseCircle,
  Pin,
  RefreshCw,
  XCircle,
} from 'lucide-react';

const ICON_MAP = {
  pending: Clock,
  working: RefreshCw,
  done: CheckCircle2,
  due: AlarmClock,
  later: PauseCircle,
  not_happened: XCircle,
  note: MessageSquare,
  voice: Mic,
  pinned: Pin,
};

export default function StatusIcon({ status, className = 'w-3.5 h-3.5 shrink-0' }) {
  const Icon = ICON_MAP[status] || Clock;
  return <Icon className={className} aria-hidden="true" />;
}

import React from 'react';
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
} from 'lucide-react-native';

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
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

interface StatusIconProps {
  status?: string;
  size?: number;
  color?: string;
}

export function StatusIcon({ status = 'pending', size = 14, color = '#94a3b8' }: StatusIconProps) {
  const Icon = ICON_MAP[status] || Clock;
  return <Icon size={size} color={color} />;
}

import type { RunStatus } from '../state/append-run-event.ts';
import type { SupervisorReach } from './call-run-supervisor.ts';

// A run whose log says `running` crashed when nothing listens on its socket. A ping that failed in
// any other way, such as a timeout, may still reach a live supervisor later.
export function isRunCrashed(status: RunStatus, reach: SupervisorReach | 'unknown'): boolean {
  return status === 'running' && reach === 'gone';
}

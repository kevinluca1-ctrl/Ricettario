// Step timer state, based on wall-clock time so it stays right when the app
// was in the background or the JS thread was busy.

export type TimerState =
  | { status: 'idle'; durationMs: number }
  | { status: 'running'; durationMs: number; endsAt: number }
  | { status: 'paused'; durationMs: number; remainingMs: number }
  | { status: 'done'; durationMs: number };

export const idleTimer = (durationSec: number): TimerState => ({
  status: 'idle',
  durationMs: Math.max(0, durationSec) * 1000,
});

export function remainingMs(state: TimerState, now: number): number {
  switch (state.status) {
    case 'idle':
      return state.durationMs;
    case 'running':
      return Math.max(0, state.endsAt - now);
    case 'paused':
      return state.remainingMs;
    case 'done':
      return 0;
  }
}

export function startTimer(state: TimerState, now: number): TimerState {
  if (state.status === 'running') return state;
  const left = state.status === 'paused' ? state.remainingMs : state.durationMs;
  return { status: 'running', durationMs: state.durationMs, endsAt: now + left };
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  if (state.status !== 'running') return state;
  return { status: 'paused', durationMs: state.durationMs, remainingMs: remainingMs(state, now) };
}

export function resetTimer(state: TimerState): TimerState {
  return { status: 'idle', durationMs: state.durationMs };
}

/** Moves a running timer to "done" once its time is up. */
export function tickTimer(state: TimerState, now: number): TimerState {
  if (state.status === 'running' && now >= state.endsAt)
    return { status: 'done', durationMs: state.durationMs };
  return state;
}

/** 90_500 ms -> "1:31", 3_725_000 ms -> "1:02:05". Rounds up so 0:00 means done. */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`;
}

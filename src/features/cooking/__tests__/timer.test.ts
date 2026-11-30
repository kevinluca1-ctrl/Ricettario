import {
  formatClock,
  idleTimer,
  pauseTimer,
  remainingMs,
  resetTimer,
  startTimer,
  tickTimer,
} from '../timer';

describe('step timer', () => {
  it('counts down from start using wall-clock time', () => {
    const running = startTimer(idleTimer(600), 1_000);
    expect(remainingMs(running, 1_000)).toBe(600_000);
    expect(remainingMs(running, 61_000)).toBe(540_000);
    expect(remainingMs(running, 999_999_999)).toBe(0);
  });

  it('pauses and resumes without losing time', () => {
    let timer = startTimer(idleTimer(60), 0);
    timer = pauseTimer(timer, 20_000);
    expect(remainingMs(timer, 50_000)).toBe(40_000);
    timer = startTimer(timer, 100_000);
    expect(remainingMs(timer, 110_000)).toBe(30_000);
  });

  it('becomes done when the time is up and can be reset', () => {
    let timer = startTimer(idleTimer(10), 0);
    expect(tickTimer(timer, 9_999).status).toBe('running');
    timer = tickTimer(timer, 10_000);
    expect(timer.status).toBe('done');
    expect(remainingMs(timer, 20_000)).toBe(0);
    expect(resetTimer(timer)).toEqual(idleTimer(10));
  });

  it('ignores starting twice and pausing when not running', () => {
    const running = startTimer(idleTimer(10), 0);
    expect(startTimer(running, 5_000)).toBe(running);
    const idle = idleTimer(10);
    expect(pauseTimer(idle, 5_000)).toBe(idle);
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [1, '0:01'],
    [59_001, '1:00'],
    [90_500, '1:31'],
    [600_000, '10:00'],
    [3_725_000, '1:02:05'],
    [-5, '0:00'],
  ])('%p ms -> %p', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });
});

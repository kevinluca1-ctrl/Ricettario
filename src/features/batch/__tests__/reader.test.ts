import { BatchReader, type Outcome } from '../reader';

type Row = { id: string };
let waiting: Row[];
let answers: Record<string, Outcome<string>[]>;
let asked: string[];
const done: string[] = [];
const failed: [string, string][] = [];
let states: { reading: string | null; paused: string | null }[];

const make = () =>
  new BatchReader<Row, string>({
    waiting: () => waiting,
    read: async ({ id }) => {
      asked.push(id);
      return answers[id]?.shift() ?? { ok: true, recipe: `${id}!` };
    },
    onRead: ({ id }, recipe) => {
      done.push(recipe);
      waiting = waiting.filter((row) => row.id !== id);
    },
    onFailed: ({ id }, problem) => {
      failed.push([id, problem]);
      waiting = waiting.filter((row) => row.id !== id);
    },
    onState: (state) => states.push(state),
  });
const settle = async () => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
  waiting = [{ id: 'a' }, { id: 'b' }];
  answers = {};
  asked = [];
  states = [];
  done.length = 0;
  failed.length = 0;
});
afterEach(() => jest.useRealTimers());

it('reads one after the other and says which', async () => {
  make().start();
  await settle();
  expect(done).toEqual(['a!', 'b!']);
  expect(states.map((state) => state.reading)).toEqual(['a', 'b', null]);
});

it('starts once, and takes on what is added meanwhile', async () => {
  const reader = make();
  reader.start();
  reader.start();
  waiting = [...waiting, { id: 'c' }];
  await settle();
  expect(asked).toEqual(['a', 'b', 'c']);
});

it('goes on with the others when one cannot be read', async () => {
  answers.a = [{ ok: false, problem: 'ai_not_a_recipe' }];
  make().start();
  await settle();
  expect(failed).toEqual([['a', 'ai_not_a_recipe']]);
  expect(done).toEqual(['b!']);
});

it('waits without a connection, and goes on by itself', async () => {
  answers.a = [{ ok: false, problem: 'ai_offline' }];
  make().start();
  await settle();
  // The next one would fail as well.
  expect(asked).toEqual(['a']);
  expect(states.at(-1)).toEqual({ reading: null, paused: 'ai_offline' });
  jest.advanceTimersByTime(30_000);
  await settle();
  expect(done).toEqual(['a!', 'b!']);
  expect(states.at(-1)).toEqual({ reading: null, paused: null });
});

it('goes on at once when it is asked to', async () => {
  answers.a = [{ ok: false, problem: 'ai_limit' }];
  const reader = make();
  reader.start();
  await settle();
  expect(states.at(-1)?.paused).toBe('ai_limit');
  // A link needs no AI, so the others had their turn.
  expect(asked).toEqual(['a', 'b']);
  reader.start();
  await settle();
  expect(done).toEqual(['b!', 'a!']);
});

it('gives up on a page that never answers, but never on a missing connection', async () => {
  waiting = [{ id: 'a' }];
  answers.a = Array.from({ length: 9 }, () => ({ ok: false, problem: 'offline' }) as const);
  make().start();
  for (let i = 0; i < 9; i += 1) {
    await settle();
    jest.advanceTimersByTime(30_000);
  }
  await settle();
  expect(failed).toEqual([['a', 'offline']]);

  waiting = [{ id: 'b' }];
  answers.b = Array.from({ length: 9 }, () => ({ ok: false, problem: 'ai_offline' }) as const);
  make().start();
  for (let i = 0; i < 9; i += 1) {
    await settle();
    jest.advanceTimersByTime(30_000);
  }
  await settle();
  expect(done).toEqual(['b!']);
});

it('stops when the app closes', async () => {
  const reader = make();
  reader.start();
  reader.stop();
  await settle();
  expect(asked).toEqual(['a']);
});

it('counts an error nobody expected as unreadable instead of standing still', async () => {
  waiting = [{ id: 'a' }];
  const reader = new BatchReader<Row, string>({
    waiting: () => waiting,
    read: () => Promise.reject(new Error('boom')),
    onRead: () => undefined,
    onFailed: ({ id }, problem) => {
      failed.push([id, problem]);
      waiting = [];
    },
    onState: () => undefined,
  });
  reader.start();
  await settle();
  expect(failed).toEqual([['a', 'unreadable']]);
});

import { DraftKeeper } from '../draftKeeper';

describe('DraftKeeper', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setUp = () => {
    const written: string[] = [];
    return { written, keeper: new DraftKeeper<string>((work) => written.push(work), 500) };
  };

  it('writes while someone types without a pause, not only afterwards', () => {
    const { keeper, written } = setUp();
    for (const text of ['R', 'Ri', 'Ris', 'Riso', 'Risot', 'Risott']) {
      keeper.keep(text);
      jest.advanceTimersByTime(200);
    }
    expect(written).toEqual(['Ris', 'Risott']);
  });

  it('writes at once when the app goes to the background', () => {
    const { keeper, written } = setUp();
    keeper.keep('Risotto');
    keeper.flush();
    expect(written).toEqual(['Risotto']);
    jest.advanceTimersByTime(1000);
    expect(written).toEqual(['Risotto']);
  });

  it('writes nothing once the recipe is saved', () => {
    const { keeper, written } = setUp();
    keeper.keep('Risotto');
    keeper.close();
    keeper.keep('Risotto!');
    keeper.flush();
    jest.advanceTimersByTime(1000);
    expect(written).toEqual([]);
  });

  it('forgets what waits when the draft is thrown away, and goes on afterwards', () => {
    const { keeper, written } = setUp();
    keeper.keep('Risotto');
    keeper.forget();
    jest.advanceTimersByTime(1000);
    keeper.keep('Pasta');
    jest.advanceTimersByTime(500);
    expect(written).toEqual(['Pasta']);
  });
});

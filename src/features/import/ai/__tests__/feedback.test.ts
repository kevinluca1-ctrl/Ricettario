import {
  cleanFeedback,
  issueBody,
  previewFeedback,
  sendFeedback,
  type FeedbackSend,
  type GitHub,
} from '../feedback';

const issue = (number: number, title: string, more: object = {}) => ({
  number,
  title,
  body: 'Text',
  html_url: `https://github.com/x/y/issues/${number}`,
  ...more,
});
const ANSWER = {
  kind: 'bug',
  title: 'Oven temperature is hard to read',
  text: 'While cooking, the temperature in the steps is too small.',
  own: {
    title: 'Ofentemperatur schlecht lesbar',
    text: 'Beim Kochen ist die Temperatur in den Schritten zu klein.',
  },
  similar: null as null | { number: number; title: string },
};
const REQUEST = {
  said: 'Die Temperatur vom Ofen ist so klein, die kann ich beim Kochen kaum lesen.',
  page: 'Cooking mode',
  uiLanguage: 'de' as const,
};
const SEND: FeedbackSend = {
  id: '0f1e2d3c-0000-4000-8000-000000000001',
  kind: 'bug',
  title: ANSWER.title,
  text: ANSWER.text,
  own: ANSWER.own,
  language: 'de',
  page: 'Cooking mode',
  version: '1.0.1',
  similar: null,
};

/** GitHub with these open issues; keeps what was sent to it. */
function gitHub(open: object[] = [], comments: object[] = []) {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  const answer: { status: number }[] = [];
  const call: GitHub = async (path, body) => {
    if (!body) return { status: 200, body: path.includes('/comments') ? comments : open };
    sent.push({ path, body });
    const status = answer.shift()?.status ?? 201;
    return { status, body: status === 201 ? issue(77, String(body.title)) : {} };
  };
  return { call, sent, answer };
}

describe('cleanFeedback', () => {
  it('takes out addresses, numbers and accounts, whatever the AI left in', () => {
    expect(cleanFeedback('Write to rita.rossi@example.com or +49 170 1234567, says @rita')).toBe(
      'Write to […] or […], says rita',
    );
  });

  it('keeps the website but not the rest of a link', () => {
    expect(cleanFeedback('Import from https://www.a.example/x?user=rita fails')).toBe(
      'Import from www.a.example fails',
    );
  });

  it('leaves amounts, times and temperatures alone', () => {
    const text = '180 °C, 1.000 g, 10-15 min, version 1.0.1, 24.12.2026';
    expect(cleanFeedback(text)).toBe(text);
  });
});

describe('previewFeedback', () => {
  it('gives the text that will be public, in English and in the language of the person', async () => {
    const seen: string[] = [];
    const result = await previewFeedback(
      REQUEST,
      async (system, messages) => {
        seen.push(system, String(messages[0]?.content));
        return JSON.stringify(ANSWER);
      },
      gitHub([issue(11, 'Edit opens the wrong language')]).call,
    );
    expect(result).toMatchObject({ ok: true, preview: ANSWER });
    expect(seen[0]).toContain('German');
    expect(seen[1]).toContain('Edit opens the wrong language');
    expect(seen[1]).toContain('Cooking mode');
  });

  it('shows the cleaned text, not what the AI wrote', async () => {
    const result = await previewFeedback(
      REQUEST,
      async () => JSON.stringify({ ...ANSWER, text: 'Too small, says rita@example.com.' }),
      gitHub().call,
    );
    expect(result).toMatchObject({ ok: true, preview: { text: 'Too small, says […].' } });
  });

  it('names a similar one only when it is really open, and never a pull request', async () => {
    const open = [issue(12, 'Larger text'), issue(13, 'A change', { pull_request: {} })];
    const ask = (number: number) =>
      previewFeedback(
        REQUEST,
        async () => JSON.stringify({ ...ANSWER, similar: { number, title: 'Größere Schrift' } }),
        gitHub(open).call,
      );
    expect(await ask(12)).toMatchObject({
      preview: { similar: { number: 12, title: 'Größere Schrift' } },
    });
    expect(await ask(13)).toMatchObject({ preview: { similar: null } });
    expect(await ask(99)).toMatchObject({ preview: { similar: null } });
  });

  it('still helps when GitHub does not answer: it is then a new one', async () => {
    const result = await previewFeedback(
      REQUEST,
      async () => JSON.stringify(ANSWER),
      async () => {
        throw new Error('offline');
      },
    );
    expect(result).toMatchObject({ ok: true, preview: { similar: null } });
  });

  it('has no second text for somebody who speaks English', async () => {
    const result = await previewFeedback(
      { ...REQUEST, uiLanguage: 'en' },
      async () => JSON.stringify(ANSWER),
      gitHub().call,
    );
    expect(result).toMatchObject({ preview: { own: null } });
  });

  it('says so when nothing can be made of it', async () => {
    const result = await previewFeedback(REQUEST, async () => '{"unclear": true}', gitHub().call);
    expect(result).toEqual({ ok: false, reason: 'not_known' });
  });
});

describe('issueBody', () => {
  it('has the summary, the own words, the page and the version', () => {
    const body = issueBody(SEND);
    expect(body).toContain('## Summary\nWhile cooking');
    expect(body).toContain('## In German\nBeim Kochen');
    expect(body).toContain('Page: Cooking mode');
    expect(body).toContain('Version: 1.0.1');
    expect(body).toContain(`<!-- feedback:${SEND.id} -->`);
  });

  it('cannot call anybody, link to other issues or hide something', () => {
    const body = issueBody({
      ...SEND,
      text: '@octocat see #12 <!-- x --> <img src=x> ![a](http://b.example/c) `code`',
      own: null,
    });
    const text = body.split('\n')[1] ?? '';
    expect(text).not.toMatch(/@|#12|<|!\[|`/);
  });
});

describe('sendFeedback', () => {
  it('makes an issue with the label', async () => {
    const hub = gitHub([issue(12, 'Larger text')]);
    expect(await sendFeedback(SEND, hub.call)).toEqual({ ok: true, number: 77 });
    expect(hub.sent).toHaveLength(1);
    expect(hub.sent[0]).toMatchObject({
      path: '/issues',
      body: { title: ANSWER.title, labels: ['feedback', 'bug'] },
    });
  });

  it('adds a comment to a similar one', async () => {
    const hub = gitHub([issue(12, 'Larger text')]);
    expect(await sendFeedback({ ...SEND, similar: 12 }, hub.call)).toEqual({
      ok: true,
      number: 12,
    });
    expect(hub.sent).toMatchObject([{ path: '/issues/12/comments' }]);
  });

  it('makes a new one when the similar one was closed meanwhile', async () => {
    const hub = gitHub([]);
    expect(await sendFeedback({ ...SEND, similar: 12 }, hub.call)).toEqual({
      ok: true,
      number: 77,
    });
    expect(hub.sent).toMatchObject([{ path: '/issues' }]);
  });

  it('never sends the same one twice', async () => {
    const mark = { body: issueBody(SEND) };
    const again = gitHub([issue(41, ANSWER.title, mark)]);
    expect(await sendFeedback(SEND, again.call)).toEqual({ ok: true, number: 41 });
    const comment = gitHub([issue(12, 'Larger text')], [mark]);
    expect(await sendFeedback({ ...SEND, similar: 12 }, comment.call)).toEqual({
      ok: true,
      number: 12,
    });
    expect([...again.sent, ...comment.sent]).toEqual([]);
  });

  it('goes without labels when GitHub does not take them', async () => {
    const hub = gitHub();
    hub.answer.push({ status: 422 });
    expect(await sendFeedback(SEND, hub.call)).toEqual({ ok: true, number: 77 });
    expect(hub.sent[1]?.body).not.toHaveProperty('labels');
  });

  it('says so when GitHub refuses or cannot be asked', async () => {
    const hub = gitHub();
    hub.answer.push({ status: 401 });
    expect(await sendFeedback(SEND, hub.call)).toEqual({ ok: false });
    // Without the list nobody knows whether it was sent already.
    const down: GitHub = async () => ({ status: 503, body: null });
    expect(await sendFeedback(SEND, down)).toEqual({ ok: false });
  });
});

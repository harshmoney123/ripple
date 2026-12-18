import { describe, expect, test } from 'bun:test';
import { confirmation, enrich, parseCommand, parsePrRef, parseState, VoiceHub, type Client } from '../../server/voice';

const sink = () => {
  const got: string[] = [];
  const c: Client = { send: (s) => got.push(s), close: () => {} };
  return { c, got, events: () => got.join('').split('\n\n').filter((f) => f.includes('event:')).map((f) => ({ event: /event: (\w+)/.exec(f)![1], data: JSON.parse(/data: (.*)/.exec(f)![1]!) })) };
};

describe('voice command validation', () => {
  test('accepts every verb with its required args', () => {
    for (const b of [
      { verb: 'focus_card', target: 'hq-finish' },
      { verb: 'open_diff', target: 'elements PR 12' },
      { verb: 'open_pr', target: 'PR 26' },
      { verb: 'switch_board', board: 'android' },
      { verb: 'zoom', level: 'overview' },
      { verb: 'pin_artifact', url: 'https://example.com/a.png' },
      { verb: 'dismiss_card' },
      { verb: 'spotlight_next_attention' },
    ]) expect(parseCommand(b).ok).toBe(true);
  });
  test('refuses unknown verbs, unknown keys, missing args and bad urls', () => {
    expect(parseCommand({ verb: 'rm_rf' })).toMatchObject({ ok: false });
    expect(parseCommand({ verb: 'zoom', level: 'overview', extra: 1 })).toMatchObject({ ok: false, error: 'unknown field: extra' });
    expect(parseCommand({ verb: 'zoom' })).toMatchObject({ ok: false, error: 'zoom needs level' });
    expect(parseCommand({ verb: 'zoom', level: 'huge' })).toMatchObject({ ok: false });
    expect(parseCommand({ verb: 'open_pr' })).toMatchObject({ ok: false });
    expect(parseCommand({ verb: 'switch_board' })).toMatchObject({ ok: false });
    expect(parseCommand({ verb: 'pin_artifact', url: 'javascript:alert(1)' })).toMatchObject({ ok: false });
    expect(parseCommand([1])).toMatchObject({ ok: false });
  });
  test('state: phases, clamped level, delegation card', () => {
    const s = parseState({ phase: 'thinking', heard: 'put PR 26 on ripple', level: 3, delegation: { id: 'd1', title: 'Open PR 26', status: 'running' } });
    expect(s.ok && s.value).toMatchObject({ phase: 'thinking', level: 1, delegation: { id: 'd1', title: 'Open PR 26', status: 'running' } });
    expect(parseState({ phase: 'dancing' }).ok).toBe(false);
    expect(parseState({ phase: 'hearing', heard: 'put pr', partial: true, source: 't3' })).toMatchObject({ ok: true, value: { partial: true, source: 't3' } });
    expect(parseState({ phase: 'hearing', source: 'fax' }).ok).toBe(false);
    expect(parseState({ phase: 'idle', delegation: { id: 'x' } }).ok).toBe(false);
    expect(parseState({ phase: 'idle', delegation: null }).ok && parseState({ phase: 'idle', delegation: null })).toMatchObject({ value: { delegation: null } });
  });
});

describe('PR references', () => {
  test('spoken and written forms', () => {
    expect(parsePrRef('PR 26')).toEqual({ repo: 'kvnloo/ripple', number: 26 });
    expect(parsePrRef('pr #26')).toEqual({ repo: 'kvnloo/ripple', number: 26 });
    expect(parsePrRef('elements PR 12')).toEqual({ repo: 'kvnloo/elements', number: 12 });
    expect(parsePrRef('z0live#293')).toEqual({ repo: 'kvnloo/z0live', number: 293 });
    expect(parsePrRef('pr:kvnloo/ripple#26')).toEqual({ repo: 'kvnloo/ripple', number: 26 });
    expect(parsePrRef('https://github.com/kvnloo/ripple/pull/25')).toEqual({ repo: 'kvnloo/ripple', number: 25 });
    expect(parsePrRef('the android build')).toBeNull();
  });
  test('enrich gives open_pr / open_diff a canonical url and a speakable title', () => {
    const c = enrich((parseCommand({ verb: 'open_diff', target: 'elements PR 12' }) as any).value);
    expect(c).toMatchObject({ url: 'https://github.com/kvnloo/elements/pull/12/files', title: 'elements PR 12', target: 'pr:kvnloo/elements#12' });
    expect(confirmation(c, 1)).toBe('The elements PR 12 diff is on Ripple.');
    expect(confirmation(c, 0)).toBe('Ripple got it, but no desk is open to show it.');
  });
  test('spotlight takes HQ decided action', () => {
    const c = enrich((parseCommand({ verb: 'spotlight_next_attention' }) as any).value, () => ({ title: 'Merge ripple#26', url: 'https://github.com/kvnloo/ripple/pull/26' }));
    expect(c).toMatchObject({ title: 'Merge ripple#26', url: 'https://github.com/kvnloo/ripple/pull/26' });
  });
});

describe('VoiceHub', () => {
  test('state is pushed to every client and replayed to late joiners', () => {
    const hub = new VoiceHub();
    const a = sink();
    hub.attach(a.c);
    hub.publishState({ phase: 'hearing', heard: 'zoom out', at: 1 });
    expect(a.events()).toEqual([{ event: 'state', data: { phase: 'hearing', heard: 'zoom out', at: 1 } }]);
    const b = sink();
    hub.attach(b.c);
    expect(b.events()[0]).toEqual({ event: 'state', data: { phase: 'hearing', heard: 'zoom out', at: 1 } });
  });
  test('command resolves with the desk ack; missed commands replay after Last-Event-ID', async () => {
    const hub = new VoiceHub();
    const a = sink();
    hub.attach(a.c);
    const cmd = (parseCommand({ verb: 'zoom', level: 'overview' }, 5, 'c1') as any).value;
    const p = hub.command(cmd, 1000);
    expect(a.events()).toEqual([{ event: 'command', data: { id: 'c1', verb: 'zoom', level: 'overview', at: 5 } }]);
    expect(hub.ack({ id: 'c1', ok: true, said: 'Zoomed out.' })).toBe(true);
    expect(await p).toEqual({ delivered: 1, ack: { id: 'c1', ok: true, said: 'Zoomed out.' } });
    const late = sink();
    hub.attach(late.c, 0);
    expect(late.events().map((e) => e.event)).toContain('command');
  });
  test('no desk: returns at once, nothing delivered', async () => {
    const hub = new VoiceHub();
    const cmd = (parseCommand({ verb: 'dismiss_card' }) as any).value;
    expect(await hub.command(cmd, 5000)).toEqual({ delivered: 0, ack: null });
  });
  test('ack timeout leaves ack null', async () => {
    const hub = new VoiceHub();
    hub.attach(sink().c);
    expect(await hub.command((parseCommand({ verb: 'dismiss_card' }) as any).value, 20)).toEqual({ delivered: 1, ack: null });
  });
  test('stream() is a real text/event-stream', async () => {
    const hub = new VoiceHub();
    hub.publishState({ phase: 'speaking', said: 'Done.', at: 2 });
    const ctl = new AbortController();
    const res = hub.stream(new Request('http://x/api/desk/voice-events', { signal: ctl.signal }));
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    const reader = res.body!.getReader();
    let text = '';
    while (!text.includes('event: state')) text += new TextDecoder().decode((await reader.read()).value);
    expect(text).toContain('"said":"Done."');
    expect(hub.size).toBe(1);
    ctl.abort();
    expect(hub.size).toBe(0);
  });
});

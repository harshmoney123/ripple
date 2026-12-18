import { describe, expect, test } from 'bun:test';
import { BoardDemandHub } from './boardDemand';

async function readChunk(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<string> {
  const { value } = await reader.read();
  return value ? new TextDecoder().decode(value) : '';
}

describe('BoardDemandHub (generic per-board real-time demand)', () => {
  test('isolates boards, stays silent at 0 viewers, wakes on stale read / manual refresh / active viewers', async () => {
    const viewers: Record<string, number> = { alpha: 0, beta: 0 };
    let clock = 100_000;
    const hub = new BoardDemandHub({
      viewerCount: (id) => viewers[id] ?? 0,
      staleMs: 12_000,
      activeIntervalMs: 15_000,
      minSignalGapMs: 4_000,
      keepaliveMs: 60_000,
      now: () => clock,
    });

    const acA = new AbortController();
    const resA = hub.stream('alpha', new Request('http://localhost/api/boards/alpha/demand/stream', { signal: acA.signal }));
    expect(resA.headers.get('content-type')).toBe('text/event-stream');
    const readerA = resA.body!.getReader();

    const helloA = await readChunk(readerA);
    expect(helloA).toContain('event: hello');
    expect(helloA).toContain('"board":"alpha"');
    expect(hub.status('alpha').bridgeClients).toBe(1);
    expect(hub.status('beta').bridgeClients).toBe(0);

    // 0 viewers -> tick does nothing
    expect(hub.tick(clock)).toBe(0);

    // Fresh put -> read within staleMs emits nothing
    hub.onBoardPut('alpha', clock);
    clock += 5_000;
    expect(hub.onBoardRead('alpha', clock)).toBe(0);

    // Stale read on alpha -> emits instant view refresh on alpha only
    clock += 10_000;
    expect(hub.onBoardRead('alpha', clock)).toBe(1);
    const ev1 = await readChunk(readerA);
    expect(ev1).toContain('event: refresh');
    expect(ev1).toContain('"board":"alpha"');
    expect(ev1).toContain('"reason":"view"');

    // Manual refresh fires immediately after short debounce
    clock += 2_000;
    expect(hub.onRefreshRequest('alpha', clock)).toBe(1);
    const ev2 = await readChunk(readerA);
    expect(ev2).toContain('"reason":"manual"');

    // Active viewers on beta do NOT trigger alpha; active viewers on alpha DO
    viewers.beta = 3;
    clock += 16_000;
    expect(hub.tick(clock)).toBe(0);

    viewers.alpha = 2;
    expect(hub.tick(clock)).toBe(1);
    const ev3 = await readChunk(readerA);
    expect(ev3).toContain('"reason":"active_viewers"');
    expect(ev3).toContain('"activeViewers":2');

    // Viewers leave -> silent again
    viewers.alpha = 0;
    clock += 20_000;
    expect(hub.tick(clock)).toBe(0);

    acA.abort();
    hub.stop();
  });
});

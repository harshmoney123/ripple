import { expect, test } from 'vitest';
import { deskHands, frames, riftNodes } from '../src/desk/cameraTracking/jarvis';
test('multipart stream survives split headers and coalesced frames', async () => {
  const bytes = new TextEncoder().encode('--x\r\nContent-Length: 2\r\n\r\nab\r\n--x\r\nContent-Length: 1\r\n\r\nc');
  const parts: Blob[] = [];
  await frames(new ReadableStream({start(controller) {
    controller.enqueue(bytes.slice(0,14)); controller.enqueue(bytes.slice(14)); controller.close();
  }}), b => parts.push(b));
  expect(await Promise.all(parts.map(b=>b.text()))).toEqual(['ab','c']);
});
const hand = Array.from({length:21}, () => [.2,.4,.1]);
const frame = {armed:true, kill:false, live:true, desk:'owner', captured:10, mirror:true, points:[hand,hand]};
test('only live frames owned by this desk drive two hands', () => {
  expect(deskHands(frame,'owner',10.1)?.[1]?.landmarks[0]).toEqual({x:.2,y:.4,z:.1});
  for (const change of [{kill:true},{armed:false},{live:false},{captured:9},{desk:'other'},{points:[[]]}])
    expect(deskHands({...frame,...change},'owner',10.1)).toBeNull();
});
test('window identity survives renames, missing windows disappear', () => {
  const w = {id:{pid:5,idx:9},title:'First',is_focused:true};
  expect(riftNodes([w])[0]?.id).toBe(riftNodes([{...w,title:'Next'}])[0]?.id);
  expect(riftNodes([w])[0]?.title).toBe('First');
  expect(riftNodes([])).toEqual([]);
});

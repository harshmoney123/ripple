import type { Win } from '@kvnloo/canvas-wm';
import type { Hand } from './gestures';

export function deskHands(raw: unknown, owner: string, now: number): Hand[] | null {
  const s = raw as Record<string,unknown> | null;
  if (!owner || s?.desk !== owner || s.armed !== true || s.kill !== false || s.live !== true ||
      typeof s.mirror !== 'boolean' || typeof s.captured !== 'number' || !Number.isFinite(s.captured) ||
      now < s.captured || now - s.captured > .2 || !Array.isArray(s.points) || s.points.length > 2) return null;
  const hands: Hand[] = [];
  for (const points of s.points) {
    if (!Array.isArray(points) || points.length !== 21 ||
        !points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))) return null;
    hands.push({ handedness:'unknown', landmarks:points.map(([x,y,z]) => ({x:s.mirror ? x : 1-x,y,z})) });
  }
  return hands;
}

type NativeWindow = { id:{pid:number;idx:number}; title:string; is_focused:boolean; app_name?:string };
export interface Snapshot { ok:boolean; armed:boolean; windows:NativeWindow[]; workspaces:{index:number;name:string;is_focused:boolean}[] }

// Reconcile by Rift identity. Never send private titles into the multiplayer board.
export function riftNodes(windows: NativeWindow[]): Win[] {
  return windows.map(w => ({id:`${w.id.pid}:${w.id.idx}`,kind:'note',title:w.title || w.app_name || 'Untitled',
    props:{focused:w.is_focused, text:w.app_name ?? ''}}));
}

/** camhub multipart JPEG parts have Content-Length. A fetch chunk can split anywhere. */
export async function frames(stream: ReadableStream<Uint8Array>, draw:(image:Blob)=>void) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = new Uint8Array(0);
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return;
      const next = new Uint8Array(pending.length + chunk.value.length);
      next.set(pending); next.set(chunk.value,pending.length); pending = next;
      while (pending.length) {
        const head = decoder.decode(pending.subarray(0,1024));
        const end = head.indexOf('\r\n\r\n');
        if (end < 0 && pending.length < 1024) break;
        const size = Number(/content-length:\s*(\d+)/i.exec(head.slice(0,end))?.[1]);
        if (end < 0 || !Number.isSafeInteger(size) || size < 1 || size > 8_000_000) throw Error('Invalid S22 frame');
        const start = end + 4;
        if (pending.length < start+size) break;
        draw(new Blob([pending.slice(start,start+size)],{type:'image/jpeg'}));
        pending = pending.subarray(start+size);
      }
    }
  } finally { await reader.cancel(); }
}

export async function request(token:string, path:string, signal:AbortSignal, body?:unknown, owner?:string) {
  const response = await fetch('/api/desk/jarvis/'+path, {signal,cache:'no-store',redirect:'error',
    method:body || owner ? 'POST':'GET', body:body ? JSON.stringify(body):undefined,
    headers:{authorization:'Bearer '+token,'x-ripple':'1','x-desk':owner ?? ''}});
  if (!response.ok) throw new Error(`Jarvis ${response.status}`);
  return response;
}

import { homedir } from 'node:os';
import { join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { parseEnvelope } from '../src/review/events';

const state = process.env.JARVIS_WM_STATE || join(homedir(), '.local/state/jarvis-wm');
const headers = { 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin' };
const deny = (status: number) => new Response(null, { status, headers });

export async function jarvis(req: Request, route: string, origin: string) {
  const secret = process.env.RIPPLE_JARVIS_TOKEN ?? '';
  const script = process.env.RIPPLE_JARVIS_SCRIPT;
  if (!script?.startsWith('/') || !/^[a-f0-9]{64}$/.test(secret)) return deny(404);
  const auth = Buffer.from(req.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (req.headers.get('host') !== new URL(origin).host || (req.headers.get('origin') ?? origin) !== origin ||
      auth.length !== expected.length || !timingSafeEqual(auth, expected)) return deny(403);
  try {
    if (req.method === 'GET' && (route === 's22' || route === 's22.jpg')) {
      const res = await fetch(`http://127.0.0.1:18790/${route}`, {signal:req.signal, redirect:'error'});
      if (!res.ok) return deny(503);
      return new Response(res.body, {headers:{...headers, 'Content-Type':res.headers.get('content-type') ?? 'image/jpeg'}});
    }
    if (req.method === 'POST' && route === 'hands') {
      const id = req.headers.get('x-desk') ?? '';
      if (!/^[a-f0-9]{32}$/.test(id)) return deny(400);
      mkdirSync(state, {recursive:true,mode:0o700});
      const path = join(state,'desk.lease');
      writeFileSync(path+'.tmp',id,{mode:0o600});
      renameSync(path+'.tmp',path);
      const res = await fetch('http://127.0.0.1:18791/state',{signal:AbortSignal.timeout(180),redirect:'error'});
      if (!res.ok) return deny(503);
      return Response.json(await res.json(),{headers});
    }
    let input: string[] | null = null;
    if (route === 'action' && req.method === 'POST') {
      const e = parseEnvelope(await req.json());
      if (!e.ok || e.event.event_type !== 'card_intent') return deny(400);
      const p = e.event.payload as { app:string; eui_action:string; ids:string[] };
      if (p.app !== 'rift' || p.ids.length !== 1 || p.eui_action.length > 32) return deny(400);
      input = [p.eui_action, p.ids[0]!];
    } else if (route !== 'windows' || req.method !== 'GET') return deny(404);
    const child = Bun.spawn(['python3','-B',script], {
      stdin: new TextEncoder().encode(JSON.stringify(input)), stdout:'pipe', stderr:'ignore',
      env:{...process.env, RIPPLE_JARVIS_TOKEN:undefined},
    });
    const out = await new Response(child.stdout).text();
    if (await child.exited) return deny(503);
    return Response.json(JSON.parse(out),{headers});
  } catch { return deny(503); }
}

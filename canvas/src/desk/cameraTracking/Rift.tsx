import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { riftIntent, rippleSequencer } from '../../ripple/events';
import { request, riftNodes, type Snapshot } from './jarvis';

export default function Rift({token,disconnect,world,left,top}:{
  token:string; disconnect:()=>void; world:HTMLDivElement|null; left:number; top:number;
}) {
  const [seq] = useState(() => rippleSequencer('local-desk','studio'));
  const [state,setState] = useState<Snapshot>();
  const [target,setTarget] = useState('');
  const [stage,setStage] = useState('work');
  const [result,setResult] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    let timer = 0;
    async function sync() {
      try { setState(await (await request(token,'windows',ctrl.signal)).json()); }
      catch { setState(undefined); }
      if (!ctrl.signal.aborted) timer = window.setTimeout(sync,500);
    }
    void sync();
    return () => { ctrl.abort(); clearTimeout(timer); };
  },[token]);
  async function send(op:string,arg='') {
    try {
      const res = await request(token,'action',AbortSignal.timeout(6000),riftIntent(seq,op,arg));
      setResult((await res.json()).ok ? `${op} sent` : `${op} refused`);
    } catch { setResult('Rift unavailable'); }
  }
  const nodes = riftNodes(state?.windows ?? []);
  return <>
    {world && createPortal(nodes.map((w,i) => (
      <article className="dk-win" key={w.id} data-rift-window={w.id} data-chrome
        style={{left:left+(i%4)*300,top:top+Math.floor(i/4)*96,width:280,height:78}}>
        <header className="dk-win-bar">{w.props?.focused ? '● ' : ''}Rift · {String(w.props?.text ?? '')}</header>
        <button disabled={!state?.armed} onClick={()=>send('focus',w.id)}>{w.title}</button>
      </article>
    )),world)}
    <aside data-chrome data-scroll aria-label="Rift" style={{position:'absolute',right:16,top:90,zIndex:40,
    background:'#111923ee',color:'white',padding:14,borderRadius:16,width:290,maxHeight:'55vh',overflow:'auto',pointerEvents:'auto'}}>
    <button onClick={disconnect}>Disconnect</button> Rift · {state?.ok ? state.armed ? 'armed':'disarmed':'offline · check service and Accessibility'}
    <fieldset disabled={!state?.ok || !state.armed}>
      <legend>Workspaces</legend>
      {state?.workspaces.map(s => <button key={s.index} aria-pressed={s.is_focused} onClick={()=>send('switch',String(s.index))}>{s.name || s.index}</button>)}
      {nodes.map(w => <article className="dk-win-bar" key={w.id}>
        <button className="dk-win-title" onClick={()=>send('focus',w.id)}>{w.props?.focused ? '● ':''}{w.title}</button>
      </article>)}
      <select aria-label="Window to modify" value={target} onChange={e=>setTarget(e.target.value)}>
        <option value="">Focused OS window</option>
        {target && !nodes.some(w=>w.id===target) && <option value={target} disabled>Window unavailable</option>}
        {nodes.map(w=><option key={w.id} value={w.id}>{w.title}</option>)}
      </select>
      {['left','right','up','down'].map(d => <button key={d} onClick={()=>target ? send('move-'+d,target) : send('move',d)}>{d}</button>)}
      <button onClick={()=>send('toggle-float',target)}>Float</button><button onClick={()=>send('toggle-fullscreen',target)}>Fullscreen</button>
      <p>Stage · workspace and focus</p>
      <input aria-label="Stage name" value={stage} onChange={e=>setStage(e.target.value)} maxLength={48}/>
      <button onClick={()=>send('save',stage)}>Save</button><button onClick={()=>send('restore',stage)}>Restore</button>
    </fieldset><output>{result}</output>
  </aside></>;
}

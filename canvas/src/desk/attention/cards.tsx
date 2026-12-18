import type { CSSProperties } from "react";
import { diffBars, TIER_LABEL, verdict, type AttentionItem } from "./score";

/**
 * Glanceable cards: each leads with a picture of its state (diff shape, CI light, frame, milestone trail),
 * text is a caption. `size` = "hero" (spotlight) | "tile" (grid) | "chip" (overview).
 */
export type CardSize = "hero" | "tile" | "chip";

const age = (m: number) => (m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`);
const shortRepo = (r: string) => r.split("/")[1] ?? r;

export function vtName(id: string): string {
  return `at-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

export function AttentionCard({ item, size, crystal, onPick, related }: { item: AttentionItem; size: CardSize; crystal?: "ghost" | "translucent" | "solid"; onPick?: (id: string) => void; related?: AttentionItem[] }) {
  const style = { viewTransitionName: vtName(item.id) } as CSSProperties;
  return (
    <article
      className={`at-card at-${size} at-k-${item.kind}`}
      data-id={item.id}
      data-kind={item.kind}
      data-tier={item.tier}
      data-crystal={crystal}
      style={style}
      onClick={onPick ? () => onPick(item.id) : undefined}
    >
      <Body item={item} size={size} related={related} />
      <footer className="at-cap">
        <span className={`at-tier t${item.tier}`}>{TIER_LABEL[item.tier]}</span>
        <b className="at-title">{item.title}</b>
        {size !== "chip" && <span className="at-why">{item.why}</span>}
        <time>{age(item.ageMin)}</time>
      </footer>
    </article>
  );
}

function Body({ item, size, related }: { item: AttentionItem; size: CardSize; related?: AttentionItem[] }) {
  if (item.pr) return <PrViz item={item} size={size} />;
  if (item.artifact) return <ArtifactViz item={item} />;
  if ((item.thread?.pulse || item.card?.pulse) && item.kind === "agent") return <AgentViz item={item} size={size} />;
  return <PortalViz item={item} size={size} related={related} />;
}

function PrViz({ item, size }: { item: AttentionItem; size: CardSize }) {
  const pr = item.pr!;
  const v = pr.visual;
  const vd = verdict(pr);
  const bars = v ? diffBars(v.files, size === "hero" ? 16 : size === "tile" ? 10 : 6) : [];
  const badges = bars.slice(0, size === "hero" ? 6 : 3);
  return (
    <div className="at-viz at-pr">
      <div className="at-pr-head">
        <span className="at-repo">{shortRepo(pr.repo)}<i>#{pr.number}</i></span>
        <span className={`at-ci ci-${v?.ci ?? "none"}`} aria-label={`CI ${v?.ci ?? "unknown"}`}><i />{v ? (v.ci === "none" ? "no CI" : v.ci) : "…"}</span>
        {!(v?.ci === "fail" && vd.tone === "bad" && vd.text === "CI red") && !(v?.ci === "none" && vd.tone === "dim") && <span className={`at-verdict v-${vd.tone}`}>{vd.glyph} {vd.text}</span>}
      </div>
      {v ? (
        <>
          {size === "hero" ? (
            <ol className="at-files" aria-label={`+${v.additions} −${v.deletions} across ${v.changedFiles} files`}>
              {bars.slice(0, 12).map((b) => (
                <li key={b.path} title={b.path}>
                  <span className="at-fpath"><i>{b.path.slice(0, Math.max(0, b.path.length - b.name.length))}</i><span>{b.name}</span></span>
                  <span className="at-fbar"><i className="at-add" style={{ width: `${Math.max(1.5, b.addH * 100)}%` }} /></span>
                  <span className="at-fbar is-del">{b.del > 0 && <i className="at-del" style={{ width: `${Math.max(3, b.delH * 100)}%` }} />}</span>
                  <span className="at-fnum"><b className="plus">+{b.add}</b>{b.del > 0 && <b className="minus">−{b.del}</b>}</span>
                </li>
              ))}
              {v.changedFiles > 12 && <li className="at-more">+{v.changedFiles - 12} more files</li>}
            </ol>
          ) : (
          <div className="at-spark" role="img" aria-label={`+${v.additions} −${v.deletions} across ${v.changedFiles} files`}>
            {bars.map((b) => (
              <div key={b.path} className="at-bar-col" title={`${b.path}  +${b.add} −${b.del}`}>
                <div className="at-up"><i className="at-add" style={{ height: `${Math.max(2, b.addH * 100)}%` }} /></div>
                <div className="at-dn">{b.del > 0 && <i className="at-del" style={{ height: `${Math.max(4, b.delH * 100)}%` }} />}</div>
              </div>
            ))}
          </div>
          )}
          <div className="at-diffnum"><b className="plus">+{v.additions.toLocaleString()}</b><b className="minus">−{v.deletions.toLocaleString()}</b><span>{v.changedFiles} files</span></div>
          {size === "tile" && (
            <div className="at-badges">{badges.map((b) => <span key={b.path} title={b.path}>{b.name}</span>)}</div>
          )}
        </>
      ) : (
        <div className="at-spark at-shimmer" aria-label="diff loading" />
      )}
    </div>
  );
}

function ArtifactViz({ item }: { item: AttentionItem }) {
  const a = item.artifact!;
  const portrait = a.h > a.w;
  return (
    <div className={`at-viz at-art${portrait ? " is-portrait" : ""}`}>
      <img src={a.thumb} alt={`${a.title}: ${a.source}`} width={a.w || undefined} height={a.h || undefined} decoding="async" draggable={false} />
      <span className={`at-art-kind k-${a.kind}`}>{a.kind === "device" ? "● live" : a.kind}</span>
    </div>
  );
}

function AgentViz({ item, size }: { item: AttentionItem; size: CardSize }) {
  const p = (item.thread?.pulse ?? item.card?.pulse)!;
  const who = item.thread ? item.thread.model : item.card ? `${item.card.assignee} · ${item.card.board}` : "";
  const ms = size === "chip" ? p.milestones.slice(-3) : p.milestones;
  const cur = ms.findIndex((m) => !m.done);
  return (
    <div className="at-viz at-agent">
      <div className="at-pulse"><i className="at-beat" /><code>{p.pulse}</code>{size !== "chip" && who && <span className="at-who">{who}</span>}</div>
      <ol className="at-miles" aria-label="milestones">
        {ms.map((m, i) => (
          <li key={`${i}-${m.label}`} className={m.done ? "done" : i === cur ? "now" : "todo"} title={m.label}><span>{m.label}</span></li>
        ))}
      </ol>
    </div>
  );
}

const BLOCK_LABEL: Record<string, string> = { needs_input: "needs your input", capability: "capability wall", transient: "flaky failure", dependency: "waiting on dependency" };
const waitTxt = (m: number) => (m < 60 ? `${Math.max(1, Math.round(m))}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`);

/** Age gauge: 7 day-segments filled to how long this has waited (stale = red). One glance says "how overdue". */
function WaitGauge({ ageMin }: { ageMin: number }) {
  const days = Math.min(7, Math.ceil(ageMin / 1440));
  return (
    <span className={`at-gauge${ageMin > 2880 ? " is-stale" : ""}`} role="img" aria-label={`waiting ${waitTxt(ageMin)}`}>
      {Array.from({ length: 7 }, (_, i) => <i key={i} className={i < days ? "on" : ""} />)}
    </span>
  );
}

/** Hero context: what else is live in the same stream, so the spotlight is never a lone sentence floating in a void. */
function Related({ of, items }: { of: AttentionItem; items?: AttentionItem[] }) {
  const list = (items ?? []).filter((i) => i.id !== of.id).slice(0, 8);
  if (list.length === 0) return null;
  return (
    <section className="at-rel" aria-label={`Also in ${of.stream}`}>
      <h4>Also in {of.stream} · {list.length}{(items?.length ?? 0) > list.length ? "+" : ""}</h4>
      <ul>
        {list.map((i) => (
          <li key={i.id} data-tier={i.tier}><i aria-hidden /><span className="k">{i.kind}</span><b>{i.title}</b><time>{age(i.ageMin)}</time></li>
        ))}
      </ul>
    </section>
  );
}

/** Decision: the ask is the picture. Big reason text, owner, urgency meter, how long it has waited. */
function DecisionViz({ item, size, related }: { item: AttentionItem; size: CardSize; related?: AttentionItem[] }) {
  const c = item.card!;
  const kind = BLOCK_LABEL[c.blockKind] ?? (c.ownerAction ? "needs you" : c.blockKind || "blocked");
  const prio = Math.max(4, Math.min(100, Math.round((c.priority / 150) * 100)));
  const body = c.reason || c.status;
  return (
    <div className="at-viz at-dec">
      <div className="at-dec-top">
        <span className="at-glyph" aria-hidden>◆</span>
        <span className="at-kindchip">{kind}</span>
        {size !== "chip" && <span className="at-dec-wait"><WaitGauge ageMin={c.ageMin} /><b>{waitTxt(c.ageMin)}</b></span>}
      </div>
      {size !== "chip" && body && <p className="at-dec-body">{body}</p>}
      {size === "hero" && <Related of={item} items={related} />}
      {size !== "chip" && (
        <dl className="at-meta">
          <div><dt>owner</dt><dd>{c.assignee || "—"}</dd></div>
          <div><dt>board</dt><dd>{c.board}</dd></div>
          <div><dt>stream</dt><dd>{c.stream}</dd></div>
          <div className="at-prio" title={`priority ${c.priority}`}><dt>priority</dt><dd><span className="at-meter"><i style={{ width: `${prio}%` }} /></span><b>{c.priority}</b></dd></div>
        </dl>
      )}
    </div>
  );
}

/** Chat: a two-bubble transcript (ask, reply) with live / waiting state. */
function ChatViz({ item, size, related }: { item: AttentionItem; size: CardSize; related?: AttentionItem[] }) {
  const h = item.chat!;
  return (
    <div className="at-viz at-chatv">
      <div className="at-chat-head">
        <span className={`at-live${h.live ? " on" : ""}`} aria-hidden />
        <code>{h.profile}</code>
        <span className="at-chat-n">{h.messageCount} msgs</span>
        {h.waitingOnKevin && <span className="at-kindchip">waiting on you</span>}
      </div>
      {size !== "chip" && (
        <>
        <div className="at-bubbles">
          {h.lastAsk && <p className="at-bub ask">{h.lastAsk}</p>}
          {h.lastReply && <p className="at-bub reply">{h.lastReply}</p>}
        </div>
        {size === "hero" && <Related of={item} items={related} />}
        </>
      )}
    </div>
  );
}

/** Thread without a pulse: status ring + model + last words + PR count. */
function ThreadViz({ item, size, related }: { item: AttentionItem; size: CardSize; related?: AttentionItem[] }) {
  const t = item.thread!;
  return (
    <div className="at-viz at-thread">
      <div className="at-dec-top">
        <span className={`at-ring s-${t.status}`} aria-hidden />
        <span className="at-kindchip">{t.status}</span>
        <code className="at-who-top">{t.model}</code>
        {t.openPrCount > 0 && <span className="at-prbadge">{t.openPrCount} PR</span>}
      </div>
      {size !== "chip" && t.lastPreview && <p className="at-dec-body">{t.lastPreview}</p>}
      {size === "hero" && <Related of={item} items={related} />}
    </div>
  );
}

function ServiceViz({ item, size, related }: { item: AttentionItem; size: CardSize; related?: AttentionItem[] }) {
  const s = item.service!;
  return (
    <div className="at-viz at-svc">
      <span className={`at-bigdot s-${s.status}`} aria-hidden />
      <div className="at-svc-state">{s.status.toUpperCase()}</div>
      {size !== "chip" && <p className="at-dec-body">{s.detail}</p>}
      {size === "hero" && <Related of={item} items={related} />}
    </div>
  );
}

/** Router for items with no PR / artifact / pulse: each kind gets a purpose-built layout instead of a lone glyph. */
function PortalViz({ item, size, related }: { item: AttentionItem; size: CardSize; related?: AttentionItem[] }) {
  if (item.card) return <DecisionViz item={item} size={size} related={related} />;
  if (item.chat) return <ChatViz item={item} size={size} related={related} />;
  if (item.thread) return <ThreadViz item={item} size={size} related={related} />;
  if (item.service) return <ServiceViz item={item} size={size} related={related} />;
  return (
    <div className="at-viz at-dec">
      <div className="at-dec-top"><span className="at-glyph" aria-hidden>◎</span><span className="at-kindchip">{item.kind}</span></div>
      {size !== "chip" && item.why && <p className="at-dec-body">{item.why}</p>}
      {item.url && size === "hero" && <a className="at-portal-open" href={item.url} target="_blank" rel="noreferrer">open window ↗</a>}
    </div>
  );
}

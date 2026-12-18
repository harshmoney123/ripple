/**
 * Ripple's own events, applied to the room. No second UI protocol: the wire
 * format is ripple's visual-review envelope (`src/review/events.ts`,
 * `ripple.review/v1`), parsed at the boundary by its own `parseEnvelope`, and
 * the mapping is keyed on the Ripple intent action each event already carries:
 *
 *   annotation  annotation_delta  user  → ink on the target card (`data.ink`, a direct human edit)
 *                                 agent → a patch proposal staging that ink beside the target
 *                                          (`suggested: true` is required by the parser; host-checked)
 *               annotation_undo   user  → removes that stroke from the target's ink
 *   gate        decision_pick     card_id = a pending run_request id → approve (pick "approve") or
 *                                          decline (any other pick); logs `hand_outcome`
 *                                 card_id = a variant_set → pick marks that variant +1
 *                                 card_id = a poll → pick is the option index → vote
 *   declare     utterance         confirmed only; capture_id "finish-line" → the Finish Line
 *                                 ("<question> done when <observable>"), otherwise → a decision
 *                                 (decision card + the shared decision log), linked to capture_id
 *                                 when that is a card
 *               object_focus      no doc change: the canvas focuses that card
 *               card_intent       no doc change (context for the agent only; never an approval)
 *
 * Agent-origin gate/declare events are refused: an agent never approves its
 * own run, sets the Finish Line or logs a decision.
 */
import { parseEnvelope, Sequencer, type Envelope, type Stroke } from "@ripple/review/events";
import type { Author, Card, InkStroke, Mark } from "@kvnloo/ripple-sync/model";
import type { RoomTransport } from "@kvnloo/ripple-sync/transport";
import { agentWrite } from "../model/agentWrite";
import { defaultSize, freeSpot, type Room } from "../model/room";
import { ui } from "../app/ui";

export type { Envelope };
export const FINISH_LINE_CAPTURE = "finish-line";

export type RippleTarget = {
  room: Room;
  transport: RoomTransport;
  me: Author;
  agent?: Author;
};

export type Applied =
  | { ok: true; action: Envelope["action"]; effect: "ink" | "ink_undo" | "patch" | "run_approved" | "run_declined" | "mark" | "vote" | "finish_line" | "decision" | "focus" | "none"; cardId?: string; runId?: string }
  | { ok: false; error: string };

const norm = (v: number) => Math.min(1, Math.max(0, v));

/** Source-normalized stroke (0..1 of the target) → ink in the target card's own pixels. */
export function inkFromStroke(s: Stroke, target: Pick<Card, "w" | "h">, by: string): InkStroke {
  const pts = s.points.map((p, i) => [
    Math.round(norm(p.x) * target.w * 10) / 10,
    Math.round(norm(p.y) * target.h * 10) / 10,
    s.pressure?.[i] ?? 0.5,
  ] as [number, number, number]);
  return { id: s.stroke_id, points: pts, color: s.color || "#e5484d", size: Math.max(1, Math.min(24, s.width || 4)), by };
}

/** "Ship the beta — done when 3 people finish onboarding" → {question, doneWhen}. */
export function splitFinishLine(text: string): { question: string; doneWhen: string } {
  const m = /^(.*?)[\s—–-]*\bdone when\b[:\s]*(.*)$/is.exec(text.trim());
  if (!m) return { question: text.trim(), doneWhen: "" };
  return { question: m[1].trim().replace(/[\s—–-]+$/, ""), doneWhen: m[2].trim() };
}

export async function applyRippleEvent(t: RippleTarget, raw: unknown): Promise<Applied> {
  const parsed = parseEnvelope(raw);
  if (!parsed.ok) return { ok: false, error: `ripple event rejected: ${parsed.error}` };
  const e = parsed.event;
  const p = e.payload as Record<string, unknown>;
  const { room, me } = t;
  try {
    switch (e.event_type) {
      case "annotation_delta": {
        const target = room.card(e.capture_id);
        if (!target) return { ok: false, error: `annotation target ${e.capture_id} not on the board` };
        if (e.origin === "agent") {
          const agent = t.agent;
          if (!agent) return { ok: false, error: "agent annotation but no agent is paired on this tab" };
          const ink = [...((target.data.ink as InkStroke[] | undefined) ?? []), inkFromStroke(p.stroke as Stroke, target, agent.peerId)];
          const prop = await agentWrite(room, t.transport, agent, (r) => r.proposePatch(agent, { cardId: target.id, baseRev: target.rev, data: { ink } }));
          return { ok: true, action: e.action, effect: "patch", cardId: prop.id };
        }
        const ink = [...((target.data.ink as InkStroke[] | undefined) ?? []).filter((s) => s.id !== (p.stroke as Stroke).stroke_id), inkFromStroke(p.stroke as Stroke, target, me.peerId)];
        room.update(me, target.id, { data: { ink } });
        return { ok: true, action: e.action, effect: "ink", cardId: target.id };
      }
      case "annotation_undo": {
        if (e.origin !== "user") return { ok: false, error: "only the owner undoes annotations" };
        const target = room.card(e.capture_id);
        if (!target) return { ok: false, error: `annotation target ${e.capture_id} not on the board` };
        if (p.undone !== true) return { ok: true, action: e.action, effect: "none", cardId: target.id };
        const ink = ((target.data.ink as InkStroke[] | undefined) ?? []).filter((s) => s.id !== p.stroke_id);
        room.update(me, target.id, { data: { ink } });
        return { ok: true, action: e.action, effect: "ink_undo", cardId: target.id };
      }
      case "decision_pick": {
        if (e.origin !== "user") return { ok: false, error: "gate events come from the owner only" };
        const id = p.card_id as string, pick = p.pick as string;
        const run = ui.get().runRequests.find((r) => r.id === id);
        if (run) {
          const approved = pick === "approve";
          ui.set((s) => ({ runRequests: s.runRequests.filter((r) => r.id !== id), runOutcomes: [...s.runOutcomes, { id, summary: run.summary, approved }] }));
          room.logEvent("hand_outcome", me.peerId, { runId: id, approved, via: "ripple", ...(run.cardId ? { cardId: run.cardId } : {}) });
          return { ok: true, action: e.action, effect: approved ? "run_approved" : "run_declined", runId: id };
        }
        const card = room.card(id);
        if (card?.type === "variant_set") {
          const ids = (card.data.variantIds as string[]) ?? [];
          if (!ids.includes(pick)) return { ok: false, error: `${pick} is not a variant of ${id}` };
          room.setMark(me, id, pick, 1 as Mark);
          return { ok: true, action: e.action, effect: "mark", cardId: id };
        }
        if (card?.type === "poll") {
          const i = Number(pick);
          if (!Number.isInteger(i) || i < 0 || i >= ((card.data.options as string[]) ?? []).length) return { ok: false, error: `bad poll option ${pick}` };
          room.vote(me, id, i);
          return { ok: true, action: e.action, effect: "vote", cardId: id };
        }
        return { ok: false, error: `nothing to gate for ${id}` };
      }
      case "utterance": {
        if (e.origin !== "user") return { ok: false, error: "declarations come from the owner only" };
        if (p.confirmed !== true) return { ok: true, action: e.action, effect: "none" };
        const text = String((p.restatement as string) || (p.text as string) || "").trim();
        if (!text) return { ok: false, error: "empty declaration" };
        if (e.capture_id === FINISH_LINE_CAPTURE) {
          room.setFinishLine(me, splitFinishLine(text));
          return { ok: true, action: e.action, effect: "finish_line" };
        }
        const near = room.card(e.capture_id);
        const size = defaultSize("decision");
        const at = near
          ? freeSpot(room.cards().values(), near.x + near.w + 24, near.y, size.w, size.h)
          : freeSpot(room.cards().values(), 0, 0, size.w, size.h);
        const card = room.transact(() => {
          const c = room.create(me, { type: "decision", ...at, data: { text } });
          room.addDecision(me, text, near ? [c.id, near.id] : [c.id]);
          return c;
        });
        return { ok: true, action: e.action, effect: "decision", cardId: card.id };
      }
      case "object_focus":
        return { ok: true, action: e.action, effect: room.card(e.capture_id) ? "focus" : "none", cardId: e.capture_id };
      default:
        return { ok: true, action: e.action, effect: "none" };
    }
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

/** Builds the dock's own events with ripple's sequencer (one per tab). */
export function rippleSequencer(sessionId: string, device: string): Sequencer {
  return new Sequencer(sessionId, device, Date.now() % 2147483647 >>> 0, 0);
}

export function declareEvent(seq: Sequencer, captureId: string, text: string): Envelope {
  const id = `u_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return seq.make("utterance", captureId, {
    utterance_id: id, card_id: captureId, candidate_id: null, t0: Date.now(), text, words: [],
    focus: null, restatement: text, confirmed: true, rule: false,
  });
}

export function riftIntent(seq: Sequencer, action: string, target: string): Envelope {
  return seq.make("card_intent", "rift", {
    doc: "rift.html", app: "rift", kind: "window", eui_action: action,
    ids: [target], label: action, authority: "none",
  });
}

export function gateEvent(seq: Sequencer, cardId: string, pick: string): Envelope {
  return seq.make("decision_pick", cardId, { card_id: cardId, pick });
}

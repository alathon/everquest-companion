/**
 * What a step line opens with before its act (questStepLine.ts): the zone it is in (`Skyshrine:
 * Hail Oglard, ...`), where it sends the player first (`Return to [[NPC]] and give them ...`) or who
 * it hails (`Hail Oglard, hand him Onyxbrand ...`). Each names the place or the NPC of the act that
 * follows. PURE.
 */
import { linksIn } from './questLine'
import { M, re } from './questStepShared'
import type { Line } from './questStepShared'


const GO_RE = /^(?:return|go back|head back|go|head|travel|run)\s+(?:back\s+)?to\b|^(?:find|locate|seek out)\b/i
const THEN_ACT_RE = /(?:,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+)?)(?=(?:give|hand|turn in|kill|say|tell|ask|loot)\b)/i

const PLACE_LEAD_RE = /^(?:in|at)\s+[^,.;]{3,60},\s*(?=(?:give|hand|turn in|kill|say|tell|ask|loot)\b)/i

/** `Hail Oglard, hand him Onyxbrand ...`: the hail names who the hand-in is to. Only before a hand-in: `Hail X and say ...` is a talk. */
const HAIL_RE = /^(?:hail|talk to|speak (?:to|with))\b/i
const THEN_GIVE_RE = /(?:,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+)?)(?=(?:give|hand|turn in)\b)/i
const ZONE_LEAD_RE = /^([A-Z][\w`' -]{2,40}?):\s+(?=[A-Z])/
const ZONE_LINK_LEAD_RE = re(`^${M}:\\s+(?=[A-Z])`)

/** `Skyshrine: Hail Oglard, ...`: a zone named before the act is where the act is. */
export function splitZone(line: Line, body: string): string {
  const names = line.ctx.names
  const linked = ZONE_LINK_LEAD_RE.exec(body)
  const plain = linked ? null : ZONE_LEAD_RE.exec(body)
  const zone = linked ? line.tok.links[Number(linked[1])].target : plain?.[1]
  if (zone === undefined || !(names.isZone(zone) || names.zoneAtStart(zone) === zone)) return body
  line.zoneLead = zone
  return body.slice((linked ?? plain)?.[0].length ?? 0)
}

/** A mob page a stretch of plain words opens with (`Oglard, hand him ...`), longest name first. */
export function mobAtStart(line: Line, text: string): string | undefined {
  const names = line.ctx.names
  const lead = /^((?:[A-Z][\w`'-]*)(?:\s+(?:[A-Z][\w`'-]*|of|the))*)/.exec(text)?.[1].split(/\s+/) ?? []
  for (let n = lead.length; n > 0; n--) {
    const name = lead.slice(0, n).join(' ')
    if (name.length >= 4 && names.isNpc(name) && !names.isZone(name) && !names.isItem(name)) return name
  }
  return undefined
}

/** `Return to [[NPC]] and give them ...`: the act is what follows; the lead-in names who. */
export function splitLead(line: Line, body: string): string {
  const place = PLACE_LEAD_RE.exec(body)
  if (place) return body.slice(place[0].length)
  const hail = HAIL_RE.exec(body)
  const go = hail ?? GO_RE.exec(body)
  if (!go) return body
  const at = (hail ? THEN_GIVE_RE : THEN_ACT_RE).exec(body)
  if (!at) return body
  // Who the lead-in names: its linked NPC, else a short name the page used before ("Return to Davorre and give him ..."), else a mob page.
  const lead = body.slice(go[0].length, at.index).trim()
  const npc = linksIn(lead, line.tok.links).find((l) => line.ctx.names.isNpc(l.target))
  // `a translucent dragon (v1)`: the lead-in as written, a note or a second clause off, is a mob page.
  const written = lead.replace(/\s*[(,].*$/, '').trim()
  const mob = line.ctx.names.isNpc(written) && !line.ctx.names.isZone(written) ? written : mobAtStart(line, lead.replace(/^(?:the|a|an)\s+/i, ''))
  // Only a hail names a mob in plain words: `Travel to Kithicor Forest, hand in ...` opens with a place.
  line.leadNpc = npc?.target ?? line.ctx.memory.npcAtStart(lead)?.name ?? (hail ? mob : undefined)
  line.ledIn = true
  return body.slice(at.index + at[0].length)
}

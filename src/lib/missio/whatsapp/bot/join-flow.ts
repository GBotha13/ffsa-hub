// ────────────────────────────────────────────────────────────
// Missio WhatsApp join talk-through — what to answer (pure)
// ────────────────────────────────────────────────────────────
// Client-safe and pure, like flow.ts. Only reached when
// MISSIO_WA_JOIN_ENABLED is on (flow.ts checks input.joinEnabled).
//
// Entry: “I’m new here” / “Find a house church” (menu opening) or the
// keywords JOIN / HOUSE CHURCH / NEW (Sunday opening). Then the same
// questions in the same order as /connect/missio. Phone is never asked:
// the sender's WhatsApp number is the phone.
//
// Nothing is written until they tap “I agree” at consent; then the engine
// writes one connect card row (source whatsapp). The follow-up at
// stage new is opened by migration 332's attach trigger, as for the web
// card. “No” writes nothing. No step names, suggests or confirms a house,
// and nothing here writes a house membership or a placement.
//
// The session is stored as flow "menu" with step "join_*": the session
// table's flow check (397 / 426) has no "join" value and this PR adds no
// migration.

import {
  JOIN_ABOUT_YOU,
  JOIN_AGE,
  JOIN_AGE_QUESTION,
  JOIN_AGREE,
  JOIN_AREA_QUESTION,
  JOIN_BAPTISM_INTEREST_QUESTION,
  JOIN_BAPTIZED_QUESTION,
  JOIN_CONSENT_QUESTION,
  JOIN_CONSENT_VERSION,
  JOIN_DECLINED,
  JOIN_EMAIL_QUESTION,
  JOIN_HEARD,
  JOIN_HEARD_QUESTION,
  JOIN_HOUSE_NO,
  JOIN_HOUSE_QUESTION,
  JOIN_HOUSE_YES,
  JOIN_KNOWS_QUESTION,
  JOIN_KNOWS_WHO_QUESTION,
  JOIN_LIFE,
  JOIN_LIFE_QUESTION,
  JOIN_NAME_KEYWORD,
  JOIN_NAME_MENU,
  JOIN_NAME_QUESTION,
  JOIN_OTHER_QUESTION,
  JOIN_PRAYER_QUESTION,
  JOIN_RETRY_CHOICE,
  JOIN_RETRY_TEXT,
  JOIN_VISIT,
  JOIN_VISIT_QUESTION,
  joinClose,
  joinEmailAsk,
} from "./join-copy";
import { CHOOSE } from "./copy";
import type { FlowDecision, FlowInput, FlowSession } from "./flow";
import type { BotMessage, JoinData } from "./types";
import type { ConnectResponseRow, ConnectSource } from "@/lib/missio/db-types";

export const JOIN_STEP_PREFIX = "join_";
export const MAX_JOIN_NAME = 80;
export const MAX_JOIN_EMAIL = 200;
export const MAX_JOIN_SHORT = 200;
export const MAX_JOIN_PRAYER = 1000;

/** Whole-message keywords that open the talk-through (any case). */
export const JOIN_KEYWORDS: ReadonlySet<string> = new Set(["join", "house church", "new"]);

const SKIP_WORDS = new Set(["skip", "skip it", "no thanks", "none"]);
/** At the prayer step, a plain "no" or "nothing" is a skip, not a request. */
const PRAYER_SKIP = new Set([...SKIP_WORDS, "no", "nothing", "not now", "no thank you"]);
const RESERVED = new Set([
  "menu", "main menu", "the menu", "back to the menu",
  "talk to a person", "a person", "person", "pastor", "a pastor", "talk to a pastor", "human", "talk to someone",
  "stop", "unsubscribe", "start",
]);

export type JoinStep =
  | "name" | "email" | "visit" | "area" | "house" | "knows" | "knows_who"
  | "age" | "life" | "life_other" | "heard" | "heard_other"
  | "baptized" | "baptism_interest" | "prayer" | "consent";

type Choice<T extends string> = { id: T; title: string; aliases?: readonly string[] };

const HOUSE: ReadonlyArray<Choice<"yes" | "no">> = [
  { id: "yes", title: JOIN_HOUSE_YES, aliases: ["yes"] },
  { id: "no", title: JOIN_HOUSE_NO, aliases: ["no", "not now"] },
];
const KNOWS: ReadonlyArray<Choice<"yes" | "no" | "skip">> = [
  { id: "yes", title: "Yes" },
  { id: "no", title: "No" },
  { id: "skip", title: "Skip" },
];
const YES_NO: ReadonlyArray<Choice<"yes" | "no">> = [
  { id: "yes", title: "Yes" },
  { id: "no", title: "No" },
];
const INTEREST: ReadonlyArray<Choice<"yes" | "maybe" | "no">> = [
  { id: "yes", title: "Yes" },
  { id: "maybe", title: "Maybe" },
  { id: "no", title: "No" },
];
const CONSENT: ReadonlyArray<Choice<"agree" | "no">> = [
  { id: "agree", title: JOIN_AGREE, aliases: ["agree", "yes"] },
  { id: "no", title: "No" },
];

/** Lowercase, curly quotes straightened, punctuation and dashes as spaces. "18-24" and "18–24" match. */
function loose(text: string | null | undefined): string {
  return (text ?? "")
    .toLowerCase()
    .replace(/[‘’`']/g, "")
    .replace(/[^\p{L}\p{N}+@]+/gu, " ")
    .trim();
}

const typed = (input: FlowInput): string => (input.inbound.kind === "text" && !input.inbound.replyId ? (input.inbound.text ?? "").trim() : "");

const idFor = (step: JoinStep, value: string) => `join:${step}:${value}`;

function pick<T extends string>(step: JoinStep, options: ReadonlyArray<Choice<T>>, input: FlowInput): T | null {
  const reply = input.inbound.replyId;
  if (reply) {
    const hit = options.find((o) => idFor(step, o.id) === reply);
    if (hit) return hit.id;
  }
  if (input.inbound.kind !== "text") return null;
  const words = loose(input.inbound.text);
  if (!words) return null;
  const hit = options.find((o) => loose(o.title) === words || (o.aliases ?? []).some((a) => loose(a) === words));
  return hit?.id ?? null;
}

function list(step: JoinStep, body: string, options: ReadonlyArray<Choice<string>>): BotMessage {
  return { kind: "list", body, button: CHOOSE, rows: options.map((o) => ({ id: idFor(step, o.id), title: o.title })) };
}

function buttons(step: JoinStep, body: string, options: ReadonlyArray<Choice<string>>): BotMessage {
  return { kind: "buttons", body, buttons: options.map((o) => ({ id: idFor(step, o.id), title: o.title })) };
}

/** The question for a step, without any lead-in (welcome, thanks, section break). */
export function joinQuestion(step: JoinStep): BotMessage {
  switch (step) {
    case "name": return { kind: "text", body: JOIN_NAME_QUESTION };
    case "email": return { kind: "text", body: JOIN_EMAIL_QUESTION };
    case "visit": return list(step, JOIN_VISIT_QUESTION, JOIN_VISIT);
    case "area": return { kind: "text", body: JOIN_AREA_QUESTION };
    case "house": return buttons(step, JOIN_HOUSE_QUESTION, HOUSE);
    case "knows": return buttons(step, JOIN_KNOWS_QUESTION, KNOWS);
    case "knows_who": return { kind: "text", body: JOIN_KNOWS_WHO_QUESTION };
    case "age": return list(step, JOIN_AGE_QUESTION, JOIN_AGE);
    case "life": return list(step, JOIN_LIFE_QUESTION, JOIN_LIFE);
    case "life_other": return { kind: "text", body: JOIN_OTHER_QUESTION };
    case "heard": return list(step, JOIN_HEARD_QUESTION, JOIN_HEARD);
    case "heard_other": return { kind: "text", body: JOIN_OTHER_QUESTION };
    case "baptized": return buttons(step, JOIN_BAPTIZED_QUESTION, YES_NO);
    case "baptism_interest": return buttons(step, JOIN_BAPTISM_INTEREST_QUESTION, INTEREST);
    case "prayer": return { kind: "text", body: JOIN_PRAYER_QUESTION };
    case "consent": return buttons(step, JOIN_CONSENT_QUESTION, CONSENT);
  }
}

export function isJoinStep(step: string | null | undefined): boolean {
  return typeof step === "string" && step.startsWith(JOIN_STEP_PREFIX);
}

/** A whole-message JOIN / HOUSE CHURCH / NEW (typed, any case). */
export function isJoinKeyword(input: FlowInput): boolean {
  if (input.inbound.kind !== "text" || input.inbound.replyId) return false;
  return JOIN_KEYWORDS.has(loose(input.inbound.text));
}

export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first || null;
}

function at(step: JoinStep, data: JoinData, replies: BotMessage[]): FlowDecision {
  return { replies, session: { flow: "menu", step: `${JOIN_STEP_PREFIX}${step}`, data: { join: data }, failures: 0 } };
}

/** Open the talk-through. Menu opening for the two menu rows; Sunday opening for a keyword. */
export function startJoin(origin: "menu" | "keyword"): FlowDecision {
  return at("name", { origin }, [{ kind: "text", body: origin === "keyword" ? JOIN_NAME_KEYWORD : JOIN_NAME_MENU }]);
}

function miss(session: NonNullable<FlowSession>, step: JoinStep): FlowDecision {
  const question = joinQuestion(step);
  const message: BotMessage =
    question.kind === "text"
      ? { kind: "text", body: `${JOIN_RETRY_TEXT} ${question.body}` }
      : { ...question, body: `${JOIN_RETRY_CHOICE}\n\n${question.body}` };
  return { replies: [message], session: { ...session, failures: session.failures + 1 } };
}

/** Free text that isn't a reserved word, a tap, or empty. */
function freeText(input: FlowInput, max: number): string | null {
  const raw = typed(input).replace(/\s+/g, " ").trim();
  if (!raw) return null;
  if (RESERVED.has(loose(raw))) return null;
  return raw.slice(0, max);
}

function parseName(input: FlowInput): string | null {
  const name = freeText(input, MAX_JOIN_NAME + 1);
  if (!name || name.length < 2 || name.length > MAX_JOIN_NAME) return null;
  if (!/\p{L}/u.test(name) || /https?:\/\//i.test(name)) return null;
  if (SKIP_WORDS.has(loose(name))) return null;
  return name;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** After "know anyone": the section break, then age. */
function aboutYou(data: JoinData): FlowDecision {
  return at("age", data, [{ kind: "text", body: JOIN_ABOUT_YOU }, joinQuestion("age")]);
}

function stepOf(session: NonNullable<FlowSession>): JoinStep {
  return session.step.slice(JOIN_STEP_PREFIX.length) as JoinStep;
}

export function joinStep(session: NonNullable<FlowSession>, input: FlowInput): FlowDecision {
  const step = stepOf(session);
  const data: JoinData = { ...(session.data.join ?? { origin: "menu" }) };
  const text = typed(input);
  const isSkip = loose(text) === "skip";

  switch (step) {
    case "name": {
      const name = parseName(input);
      if (!name) return miss(session, step);
      return at("email", { ...data, name }, [{ kind: "text", body: joinEmailAsk(firstNameOf(name)) }]);
    }
    case "email": {
      if (isSkip) return at("visit", { ...data, email: null }, [joinQuestion("visit")]);
      if (!text || text.length > MAX_JOIN_EMAIL || !EMAIL.test(text)) return miss(session, step);
      return at("visit", { ...data, email: text.toLowerCase() }, [joinQuestion("visit")]);
    }
    case "visit": {
      const visit = pick(step, JOIN_VISIT, input);
      if (!visit) return miss(session, step);
      return at("area", { ...data, visitType: visit }, [joinQuestion("area")]);
    }
    case "area": {
      const area = freeText(input, MAX_JOIN_SHORT);
      if (!area || isSkip) return miss(session, step);
      // Area only. No house is looked up or suggested here.
      return at("house", { ...data, area }, [joinQuestion("house")]);
    }
    case "house": {
      const house = pick(step, HOUSE, input);
      if (!house) return miss(session, step);
      return at("knows", { ...data, wantsHouseChurch: house === "yes" }, [joinQuestion("knows")]);
    }
    case "knows": {
      const knows = pick(step, KNOWS, input);
      if (!knows) return miss(session, step);
      if (knows === "yes") return at("knows_who", { ...data, knowsSomeone: true }, [joinQuestion("knows_who")]);
      return aboutYou({ ...data, knowsSomeone: knows === "no" ? false : null, knowsSomeoneNames: null });
    }
    case "knows_who": {
      const who = freeText(input, MAX_JOIN_SHORT);
      if (!who || isSkip) return miss(session, step);
      return aboutYou({ ...data, knowsSomeoneNames: who });
    }
    case "age": {
      const age = pick(step, JOIN_AGE, input);
      if (!age) return miss(session, step);
      return at("life", { ...data, ageRange: age }, [joinQuestion("life")]);
    }
    case "life": {
      const life = pick(step, JOIN_LIFE, input);
      if (!life) return miss(session, step);
      if (life === "other") return at("life_other", { ...data, lifeStage: life }, [joinQuestion("life_other")]);
      return at("heard", { ...data, lifeStage: life, lifeStageOther: null }, [joinQuestion("heard")]);
    }
    case "life_other": {
      const other = freeText(input, MAX_JOIN_SHORT);
      if (!other || isSkip) return miss(session, step);
      return at("heard", { ...data, lifeStageOther: other }, [joinQuestion("heard")]);
    }
    case "heard": {
      const heard = pick(step, JOIN_HEARD, input);
      if (!heard) return miss(session, step);
      if (heard === "other") return at("heard_other", { ...data, heardAbout: heard }, [joinQuestion("heard_other")]);
      return at("baptized", { ...data, heardAbout: heard, heardAboutOther: null }, [joinQuestion("baptized")]);
    }
    case "heard_other": {
      const other = freeText(input, MAX_JOIN_SHORT);
      if (!other || isSkip) return miss(session, step);
      return at("baptized", { ...data, heardAboutOther: other }, [joinQuestion("baptized")]);
    }
    case "baptized": {
      const baptized = pick(step, YES_NO, input);
      if (!baptized) return miss(session, step);
      if (baptized === "yes") return at("prayer", { ...data, baptized: true, baptismInterest: null }, [joinQuestion("prayer")]);
      return at("baptism_interest", { ...data, baptized: false }, [joinQuestion("baptism_interest")]);
    }
    case "baptism_interest": {
      const interest = pick(step, INTEREST, input);
      if (!interest) return miss(session, step);
      return at("prayer", { ...data, baptismInterest: interest }, [joinQuestion("prayer")]);
    }
    case "prayer": {
      if (isSkip || PRAYER_SKIP.has(loose(text))) return at("consent", { ...data, wantsPrayer: false, prayerRequest: null }, [joinQuestion("consent")]);
      const request = freeText(input, MAX_JOIN_PRAYER);
      if (!request) return miss(session, step);
      return at("consent", { ...data, wantsPrayer: true, prayerRequest: request }, [joinQuestion("consent")]);
    }
    case "consent": {
      const answer = pick(step, CONSENT, input);
      if (!answer) return miss(session, step);
      // No: nothing is written. The session ends; "menu" starts again.
      if (answer === "no") return { replies: [{ kind: "text", body: JOIN_DECLINED }], session: { close: "cancelled" } };
      const answers = completeAnswers(data);
      if (!answers) return startJoin(data.origin ?? "menu");
      return {
        replies: [{ kind: "text", body: joinClose(firstNameOf(answers.name), answers.wantsHouseChurch) }],
        session: { flow: "rest", step: "done", data: {}, failures: 0 },
        joinResponse: answers,
      };
    }
    default:
      return startJoin(data.origin ?? "menu");
  }
}

/** Everything the talk-through collected, checked against the form's rules. */
export type JoinAnswers = {
  origin: "menu" | "keyword";
  name: string;
  email: string | null;
  visitType: (typeof JOIN_VISIT)[number]["id"];
  area: string;
  wantsHouseChurch: boolean;
  knowsSomeone: boolean | null;
  knowsSomeoneNames: string | null;
  ageRange: (typeof JOIN_AGE)[number]["id"];
  lifeStage: (typeof JOIN_LIFE)[number]["id"];
  lifeStageOther: string | null;
  heardAbout: (typeof JOIN_HEARD)[number]["id"];
  heardAboutOther: string | null;
  baptized: boolean;
  baptismInterest: "yes" | "maybe" | "no" | null;
  wantsPrayer: boolean;
  prayerRequest: string | null;
};

/** Null when a required answer is missing (an old or tampered session): start again rather than write half a row. */
export function completeAnswers(data: JoinData): JoinAnswers | null {
  const { name, visitType, area, wantsHouseChurch, ageRange, lifeStage, heardAbout, baptized } = data;
  if (!name || !visitType || !area || typeof wantsHouseChurch !== "boolean" || !ageRange || !lifeStage || !heardAbout || typeof baptized !== "boolean") return null;
  if (lifeStage === "other" && !data.lifeStageOther) return null;
  if (heardAbout === "other" && !data.heardAboutOther) return null;
  if (!baptized && !data.baptismInterest) return null;
  const knowsSomeone = typeof data.knowsSomeone === "boolean" ? data.knowsSomeone : null;
  if (knowsSomeone === true && !data.knowsSomeoneNames) return null;
  if (typeof data.wantsPrayer !== "boolean") return null;
  return {
    origin: data.origin ?? "menu",
    name,
    email: data.email ?? null,
    visitType,
    area,
    wantsHouseChurch,
    knowsSomeone,
    knowsSomeoneNames: knowsSomeone === true ? (data.knowsSomeoneNames ?? null) : null,
    ageRange,
    lifeStage,
    lifeStageOther: lifeStage === "other" ? (data.lifeStageOther ?? null) : null,
    heardAbout,
    heardAboutOther: heardAbout === "other" ? (data.heardAboutOther ?? null) : null,
    baptized,
    baptismInterest: baptized ? null : (data.baptismInterest ?? null),
    wantsPrayer: data.wantsPrayer,
    prayerRequest: data.wantsPrayer ? (data.prayerRequest ?? null) : null,
  };
}

/**
 * The connect card row (draft.md §9; Hub Data's 471 columns in db-types.ts).
 * campus defaults to potch; no house, no placement, no preferred house. The
 * 471 pair checks hold by construction: knows_someone_names only when
 * knows_someone is true, *_other only for "other", baptism_interest only
 * when baptized is false (completeAnswers nulls them otherwise).
 */
export type JoinResponseRow = Pick<
  ConnectResponseRow,
  | "org_id" | "name" | "phone" | "email" | "visit_type" | "area" | "wants_house_church"
  | "knows_someone" | "knows_someone_names" | "age_range" | "life_stage" | "life_stage_other"
  | "heard_about" | "heard_about_other" | "baptized" | "baptism_interest" | "wants_prayer"
  | "prayer_request" | "data_consent_at" | "consent_version"
> & {
  /** Service-role insert, like qr and pco. */
  source: Extract<ConnectSource, "whatsapp">;
  campus: "potch";
  whatsapp_opt_in: true;
  /** The sender's WhatsApp number (E.164). phone_e164 is filled by migration 332's trigger from this. */
  phone: string;
};

export function joinResponseRow(answers: JoinAnswers, ctx: { orgId: string; phoneE164: string; consentAt: string }): JoinResponseRow {
  return {
    org_id: ctx.orgId,
    source: "whatsapp",
    name: answers.name,
    phone: ctx.phoneE164,
    email: answers.email,
    visit_type: answers.visitType,
    area: answers.area,
    campus: "potch",
    wants_house_church: answers.wantsHouseChurch,
    knows_someone: answers.knowsSomeone,
    knows_someone_names: answers.knowsSomeoneNames,
    age_range: answers.ageRange,
    life_stage: answers.lifeStage,
    life_stage_other: answers.lifeStageOther,
    heard_about: answers.heardAbout,
    heard_about_other: answers.heardAboutOther,
    baptized: answers.baptized,
    baptism_interest: answers.baptismInterest,
    wants_prayer: answers.wantsPrayer,
    prayer_request: answers.prayerRequest,
    data_consent_at: ctx.consentAt,
    consent_version: JOIN_CONSENT_VERSION,
    whatsapp_opt_in: true,
  };
}

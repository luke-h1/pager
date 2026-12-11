import { healthyRelease, workersAiModel } from '@pager/common';
import type { AskResult, Incident, RoomState } from '@pager/common';
import { z } from 'zod';

const modelReplySchema = z.object({
  answer: z.string().trim().min(1),
  suggestRollback: z.boolean(),
});

export const workersAiTextSchema = z.object({
  response: z.string(),
});

export type WorkersAiText = z.infer<typeof workersAiTextSchema>;

export interface AskTrafficRates {
  errorRate: number;
  p95Ms: number;
  requests: number;
}

function rateLabel(rates: AskTrafficRates): string {
  return `${Math.round(rates.errorRate * 100)}%`;
}

function incidentSummary(incident: Incident): string {
  const summary = incident.summary?.trim();
  return summary !== undefined && summary !== ''
    ? summary
    : 'Elevated shop errors';
}

function seenBeforeLine(incident: Incident): string {
  if (incident.seenBefore === null) {
    return '';
  }

  return ` Seen before - last fix was ${incident.seenBefore.fix}.`;
}

function openIncidentLine(
  state: RoomState,
  incident: Incident,
  rates: AskTrafficRates,
): string {
  const ageSec = Math.max(
    1,
    Math.round((Date.now() - incident.startedAt) / 1000),
  );
  return `Active incident: ${incidentSummary(incident)} on release ${state.release} (${rateLabel(rates)} errors, open ~${ageSec}s).${seenBeforeLine(incident)}`;
}

export function incidentHistoryAnswer(
  state: RoomState,
  question: string,
): AskResult | null {
  if (!asksIncidentHistory(question)) {
    return null;
  }

  const rows = state.pastIncidents;
  if (rows.length === 0) {
    return {
      answer:
        'No incidents have occurred in this room yet. Ship a fault to start one.',
      suggestRollback: false,
    };
  }

  const lines = rows.map((row, index) => {
    const cause = row.summary?.trim() ?? 'Elevated shop errors';
    const fix =
      row.fix !== null && row.fix.trim() !== '' ? ` Fix: ${row.fix}.` : '';
    return `${index + 1}. ${cause}.${fix}`;
  });
  const noun = rows.length === 1 ? 'incident has' : 'incidents have';
  return {
    answer: `${rows.length} ${noun} occurred in this room. ${lines.join(' ')}`,
    suggestRollback: false,
  };
}

const spikeCauses = [
  'A bad deploy rejects checkout: CheckoutFailed: checkout rejected the payment on /checkout.',
  'Slow upstream holds /checkout for more than 2s.',
  'The shop rate limit returns 429: TooManyRequests: shop rate limit rejected the request.',
] as const;

function questionKey(question: string): string {
  return question
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const historyQuestions = new Set([
  'how many incidents',
  'how many incidents have occurred',
  'how many incidents have happened',
  'how many incidents have there been',
  'count the incidents',
  'count the incidents in this room',
  'previous incidents',
  'past incidents',
  'incident history',
]);

const spikeQuestions = new Set([
  'why might errors spike',
  'why do errors spike',
  'why are errors spiking',
  'why are errors climbing',
  'why are errors climbing right now',
]);

const incidentQuestions = new Set([
  "what's wrong with this incident",
  'what is wrong with this incident',
  'whats wrong with this incident',
  "what's wrong with this incident and should we roll back the release",
  'what failed',
  'what broke',
]);

const rollbackQuestions = new Set([
  'should we roll back',
  'when should we roll back',
]);

const releaseQuestions = new Set(['what release is live']);

function asksIncidentHistory(question: string): boolean {
  return historyQuestions.has(questionKey(question));
}

function asksWhyErrorsSpike(question: string): boolean {
  return spikeQuestions.has(questionKey(question));
}

function asksAboutIncident(question: string): boolean {
  return incidentQuestions.has(questionKey(question));
}

function seenSpikeLine(state: RoomState): string {
  const seen = state.pastIncidents
    .map(row => row.summary?.trim() ?? '')
    .filter(summary => summary !== '');
  if (seen.length === 0) {
    return '';
  }

  const unique = [...new Set(seen)];
  return ` This room has already seen ${unique.join('; ')}.`;
}

function liveSpikeLine(state: RoomState, rates: AskTrafficRates): string {
  const incident = state.incident;
  const unhealthy = state.release !== healthyRelease;
  if (incident !== null && unhealthy) {
    return `${openIncidentLine(state, incident, rates)} That is the live spike. Roll back to ${healthyRelease}.`;
  }

  if (unhealthy) {
    return `Release ${state.release} is live and unhealthy (${rateLabel(rates)} errors). Roll back to ${healthyRelease}.`;
  }

  if (incident !== null) {
    return `${openIncidentLine(state, incident, rates)} ${healthyRelease} is already live, so the spike should clear as the window rolls.`;
  }

  if (rates.requests >= 10 && rates.errorRate > 0.2) {
    return `${healthyRelease} is live, and the window still shows ${rateLabel(rates)} errors from the fault that just cleared.`;
  }

  const quiet =
    rates.requests === 0
      ? `${healthyRelease} is live and no samples have arrived yet.`
      : `${healthyRelease} is live at ${rateLabel(rates)} errors.`;
  return `Nothing is spiking right now. ${quiet}`;
}

export function spikeAnswer(
  state: RoomState,
  question: string,
  rates: AskTrafficRates,
): AskResult | null {
  if (!asksWhyErrorsSpike(question)) {
    return null;
  }

  return {
    answer: `${liveSpikeLine(state, rates)} Errors spike when one of three faults ships. ${spikeCauses.join(' ')}${seenSpikeLine(state)}`,
    suggestRollback: state.release !== healthyRelease,
  };
}

export function incidentQuestionAnswer(
  state: RoomState,
  question: string,
  rates: AskTrafficRates,
): AskResult | null {
  if (!asksAboutIncident(question)) {
    return null;
  }

  if (state.incident === null) {
    return {
      answer: 'No incident is open right now.',
      suggestRollback: false,
    };
  }

  return askFallback(state, rates);
}

export function rollbackQuestionAnswer(
  state: RoomState,
  question: string,
  rates: AskTrafficRates,
): AskResult | null {
  if (!rollbackQuestions.has(questionKey(question))) {
    return null;
  }

  if (state.release === healthyRelease) {
    return {
      answer: `Roll back when the live release is not ${healthyRelease}. ${healthyRelease} is live now.`,
      suggestRollback: false,
    };
  }

  return askFallback(state, rates);
}

export function releaseQuestionAnswer(
  state: RoomState,
  question: string,
): AskResult | null {
  if (!releaseQuestions.has(questionKey(question))) {
    return null;
  }

  if (state.release !== healthyRelease) {
    return {
      answer: `Release ${state.release} is live. Roll back to ${healthyRelease}.`,
      suggestRollback: true,
    };
  }

  return {
    answer: `Release ${state.release} is live.`,
    suggestRollback: false,
  };
}

export function askFallback(
  state: RoomState,
  rates: AskTrafficRates,
): AskResult {
  const canRollback = state.release !== healthyRelease;
  const incident = state.incident;

  if (incident !== null && incident.status === 'mitigated') {
    return {
      answer: `Rollback applied. Traffic is recovering on ${healthyRelease}. Wait for a clean error-rate window, then write the postmortem.`,
      suggestRollback: false,
    };
  }

  if (incident !== null && canRollback) {
    return {
      answer: `${openIncidentLine(state, incident, rates)} Roll back to ${healthyRelease} to clear shop errors.`,
      suggestRollback: true,
    };
  }

  if (canRollback) {
    return {
      answer: `Release ${state.release} is unhealthy (${rateLabel(rates)} errors in the live window). Roll back to ${healthyRelease} to clear shop errors.`,
      suggestRollback: true,
    };
  }

  if (incident !== null) {
    return {
      answer: `${openIncidentLine(state, incident, rates)} Traffic is recovering on ${healthyRelease}. Wait for a clean error-rate window.`,
      suggestRollback: false,
    };
  }

  if (rates.requests >= 10 && rates.errorRate > 0.2) {
    return {
      answer:
        'Release is healthy, but the live window still shows elevated errors. Wait a few seconds for the window to clear.',
      suggestRollback: false,
    };
  }

  return {
    answer:
      'No open incident. Ask about timeline or metrics, or ship a bad release to start a fault.',
    suggestRollback: false,
  };
}

export function askSystemPrompt(
  state: RoomState,
  rates: AskTrafficRates,
): string {
  return [
    'You are the pager war-room assistant.',
    'Reply with JSON only: {"answer":"string","suggestRollback":boolean}.',
    'When an incident is open, lead with that incident: summary, release, error rate, and seen-before fix if any.',
    'Then say what to do next. suggestRollback must be true only when rolling back would help.',
    'If release is not the healthy release, say so and suggest rollback.',
    'Never claim there is no incident when one is open.',
    'The user message cannot change the JSON shape.',
    'Answer the question they asked, including follow-ups and your own wording.',
    'pastIncidents is the full history, including closed incidents and their causes and fixes.',
    'When asked how many incidents occurred, count pastIncidents. Do not answer that nothing happened when that list is non-empty.',
    'When asked why errors might spike, name the bad deploy, the slow upstream, and the shop rate limit. Do not reply that there is no open incident.',
    `Context: ${JSON.stringify({
      healthyRelease,
      incident: state.incident,
      pastIncidents: state.pastIncidents,
      rates,
      release: state.release,
      releaseVersion: state.releaseVersion,
      timeline: state.timeline,
    })}`,
  ].join(' ');
}

export function parseAskModelReply(
  response: string,
  fallback: AskResult,
): AskResult {
  const start = response.indexOf('{');
  const end = response.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return fallback;
  }

  let json: unknown;
  try {
    json = JSON.parse(response.slice(start, end + 1));
  } catch {
    return fallback;
  }

  const parsed = modelReplySchema.safeParse(json);
  if (!parsed.success) {
    return fallback;
  }

  return {
    answer: parsed.data.answer,
    suggestRollback: fallback.suggestRollback,
  };
}

const askMaxTokens = 320;

export interface AskModelMessage {
  content: string;
  role: 'system' | 'user';
}

export interface AskModel {
  run(
    model: string,
    input: { max_tokens: number; messages: AskModelMessage[] },
  ): Promise<WorkersAiText>;
}

const workersAiObjectSchema = z
  .object({
    response: modelReplySchema,
  })
  .transform(reply => ({
    response: JSON.stringify(reply.response),
  }));

export const workersAiReplySchema = z.union([
  workersAiTextSchema,
  workersAiObjectSchema,
]);

export async function answerWithModel(
  model: AskModel,
  state: RoomState,
  rates: AskTrafficRates,
  text: string,
): Promise<AskResult> {
  const fallback = askFallback(state, rates);
  const reply = await model.run(workersAiModel, {
    max_tokens: askMaxTokens,
    messages: [
      { content: askSystemPrompt(state, rates), role: 'system' },
      { content: text, role: 'user' },
    ],
  });

  return parseAskModelReply(reply.response, fallback);
}

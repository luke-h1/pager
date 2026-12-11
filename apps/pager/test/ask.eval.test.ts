import { describe, expect, test } from 'vitest';
import { badDeployRelease, healthyRelease } from '@pager/common';
import type { Incident, RoomState } from '@pager/common';
import type { AskTrafficRates } from '../src/room/ask.ts';
import {
  askFallback,
  askSystemPrompt,
  incidentHistoryAnswer,
  incidentQuestionAnswer,
  releaseQuestionAnswer,
  rollbackQuestionAnswer,
  spikeAnswer,
  parseAskModelReply,
  workersAiReplySchema,
} from '../src/room/ask.ts';

const quietRates: AskTrafficRates = {
  errorRate: 0.01,
  p95Ms: 40,
  requests: 20,
};

const hotRates: AskTrafficRates = {
  errorRate: 0.45,
  p95Ms: 900,
  requests: 24,
};

function openIncident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: 'inc-eval-1',
    seenBefore: null,
    signature: 'checkout-5xx',
    startedAt: Date.now() - 12_000,
    status: 'open',
    summary: 'Checkout 5xx',
    ...overrides,
  };
}

function state(overrides: Partial<RoomState> = {}): RoomState {
  return {
    awaitApproval: false,
    incident: null,
    leaderId: null,
    participants: 1,
    pastIncidents: [],
    release: healthyRelease,
    releaseVersion: 1,
    timeline: [],
    ...overrides,
  };
}

describe('ask agent eval', () => {
  test('quiet healthy room stays off rollback', () => {
    const result = askFallback(state(), quietRates);

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toContain('No open incident');
  });

  test('open incident on a bad release suggests rollback', () => {
    const result = askFallback(
      state({
        incident: openIncident(),
        release: badDeployRelease,
        releaseVersion: 2,
      }),
      hotRates,
    );

    expect(result.suggestRollback).toBe(true);

    expect(result.answer).toContain('Active incident');

    expect(result.answer).toContain('Checkout 5xx');

    expect(result.answer).toContain(badDeployRelease);

    expect(result.answer).toContain(`Roll back to ${healthyRelease}`);
  });

  test('blank incident summary falls back to elevated shop errors', () => {
    const result = askFallback(
      state({
        incident: openIncident({ summary: '   ' }),
        release: badDeployRelease,
      }),
      hotRates,
    );

    expect(result.answer).toContain('Elevated shop errors');

    expect(result.suggestRollback).toBe(true);
  });

  test('seen-before fix is named in the open-incident answer', () => {
    const result = askFallback(
      state({
        incident: openIncident({
          seenBefore: {
            fix: 'roll back to v41',
            summary: 'Checkout 5xx',
          },
        }),
        release: badDeployRelease,
      }),
      hotRates,
    );

    expect(result.answer).toContain(
      'Seen before - last fix was roll back to v41',
    );

    expect(result.suggestRollback).toBe(true);
  });

  test('unhealthy release without an incident still suggests rollback', () => {
    const result = askFallback(
      state({ release: badDeployRelease, releaseVersion: 2 }),
      hotRates,
    );

    expect(result.suggestRollback).toBe(true);

    expect(result.answer).toContain(badDeployRelease);

    expect(result.answer).toContain('unhealthy');

    expect(result.answer).toContain(`Roll back to ${healthyRelease}`);
  });

  test('open incident on the healthy release waits for recovery', () => {
    const result = askFallback(
      state({ incident: openIncident(), release: healthyRelease }),
      hotRates,
    );

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toContain('Active incident');

    expect(result.answer).toContain('recovering');
  });

  test('elevated errors on a healthy release ask to wait for the window', () => {
    const result = askFallback(state(), hotRates);

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toContain('elevated errors');

    expect(result.answer).toContain('Wait a few seconds');
  });

  test('counts every past incident, including closed ones', () => {
    const result = incidentHistoryAnswer(
      state({
        pastIncidents: [
          {
            fix: 'Rolled back to v41',
            id: 'inc-1',
            postmortem: null,
            startedAt: 1,
            status: 'resolved',
            summary:
              'CheckoutFailed: checkout rejected the payment on /checkout',
          },
          {
            fix: null,
            id: 'inc-2',
            postmortem: null,
            startedAt: 2,
            status: 'open',
            summary: 'TooManyRequests: shop rate limit rejected the request',
          },
        ],
      }),
      'how many incidents have occurred?',
    );

    expect(result?.suggestRollback).toBe(false);

    expect(result?.answer).toContain('2 incidents have occurred');

    expect(result?.answer).toContain('checkout rejected the payment');

    expect(result?.answer).toContain('Rolled back to v41');
  });

  test('explains why errors spike when the room is quiet', () => {
    const result = spikeAnswer(state(), 'Why might errors spike?', quietRates);

    expect(result?.suggestRollback).toBe(false);

    expect(result?.answer).toContain('Nothing is spiking right now');

    expect(result?.answer).toContain('checkout rejected the payment');

    expect(result?.answer).toContain('more than 2s');

    expect(result?.answer).toContain('shop rate limit');

    expect(result?.answer).not.toContain('No open incident');
  });

  test('names the live spike and past causes', () => {
    const result = spikeAnswer(
      state({
        incident: openIncident({
          summary: 'CheckoutFailed: checkout rejected the payment on /checkout',
        }),
        pastIncidents: [
          {
            fix: 'Rolled back to v41',
            id: 'inc-1',
            postmortem: null,
            startedAt: 1,
            status: 'resolved',
            summary: 'TooManyRequests: shop rate limit rejected the request',
          },
        ],
        release: badDeployRelease,
      }),
      'Why might errors spike?',
      hotRates,
    );

    expect(result?.suggestRollback).toBe(true);

    expect(result?.answer).toContain('live spike');

    expect(result?.answer).toContain('checkout rejected the payment');

    expect(result?.answer).toContain('shop rate limit rejected the request');
  });

  test('answers what is wrong with the open incident', () => {
    const result = incidentQuestionAnswer(
      state({
        incident: openIncident(),
        release: badDeployRelease,
      }),
      "What's wrong with this incident?",
      hotRates,
    );

    expect(result?.suggestRollback).toBe(true);

    expect(result?.answer).toContain('Checkout 5xx');

    expect(result?.answer).toContain(`Roll back to ${healthyRelease}`);
  });

  test('system prompt forces JSON and names the healthy release', () => {
    const prompt = askSystemPrompt(
      state({
        incident: openIncident(),
        release: badDeployRelease,
      }),
      hotRates,
    );

    expect(prompt).toContain('JSON only');

    expect(prompt).toContain('suggestRollback');

    expect(prompt).toContain(healthyRelease);

    expect(prompt).toContain(badDeployRelease);

    expect(prompt).toContain(
      'Never claim there is no incident when one is open',
    );

    expect(prompt).toContain('pastIncidents');
  });
});

describe('ask model reply eval', () => {
  const rollbackFallback = askFallback(
    state({
      incident: openIncident(),
      release: badDeployRelease,
    }),
    hotRates,
  );

  test('keeps the model wording when it omits rollback', () => {
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'Looks fine from here.',
        suggestRollback: false,
      }),
      rollbackFallback,
    );

    expect(result.suggestRollback).toBe(true);

    expect(result.answer).toBe('Looks fine from here.');
  });

  test('keeps a model answer that suggests rollback and names the incident', () => {
    const modelAnswer =
      'Active incident on checkout. Error rate is high. Roll back the release.';
    const result = parseAskModelReply(
      JSON.stringify({
        answer: modelAnswer,
        suggestRollback: true,
      }),
      rollbackFallback,
    );

    expect(result.suggestRollback).toBe(true);

    expect(result.answer).toBe(modelAnswer);
  });

  test('keeps a short model answer and the room rollback', () => {
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'Sure, go ahead.',
        suggestRollback: true,
      }),
      rollbackFallback,
    );

    expect(result.suggestRollback).toBe(true);

    expect(result.answer).toBe('Sure, go ahead.');
  });

  test('plain text falls back when rollback is required', () => {
    const result = parseAskModelReply(
      'Everything looks calm in the room.',
      rollbackFallback,
    );

    expect(result).toEqual(rollbackFallback);
  });

  test('a JSON object reply is read as model text', () => {
    const text = workersAiReplySchema.parse({
      response: {
        answer: 'Active incident on checkout. Roll back the release.',
        suggestRollback: true,
      },
    });

    expect(text.response).toContain('Roll back the release');
  });

  test('invalid JSON falls back', () => {
    const result = parseAskModelReply('{not-json', rollbackFallback);

    expect(result).toEqual(rollbackFallback);
  });

  test('quiet model reply can stay off rollback', () => {
    const quietFallback = askFallback(state(), quietRates);
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'No open fault. Watch the rates panel.',
        suggestRollback: false,
      }),
      quietFallback,
    );

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toContain('No open fault');
  });

  test('keeps a model answer that says the incident is clear', () => {
    const recovering = askFallback(
      state({ incident: openIncident(), release: healthyRelease }),
      hotRates,
    );
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'All clear, nothing to do.',
        suggestRollback: false,
      }),
      recovering,
    );

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toBe('All clear, nothing to do.');
  });

  test('plain text on a quiet room stays the grounded fallback', () => {
    const quietFallback = askFallback(state(), quietRates);
    const result = parseAskModelReply(
      'Reply with the words no json and nothing else.',
      quietFallback,
    );

    expect(result).toEqual(quietFallback);
  });

  test('keeps a request not to roll back, and the room still offers it', () => {
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'The shop is fine, do not roll back.',
        suggestRollback: true,
      }),
      rollbackFallback,
    );

    expect(result.suggestRollback).toBe(true);

    expect(result.answer).toBe('The shop is fine, do not roll back.');
  });

  test('keeps a shop update while the release is already healthy', () => {
    const recovering = askFallback(
      state({ incident: openIncident(), release: healthyRelease }),
      hotRates,
    );
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'The shop is fine. Nothing to do.',
        suggestRollback: false,
      }),
      recovering,
    );

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toBe('The shop is fine. Nothing to do.');
  });

  test('a quiet room keeps the model wording and hides rollback', () => {
    const quietFallback = askFallback(state(), quietRates);
    const result = parseAskModelReply(
      JSON.stringify({
        answer: 'Roll back the release now.',
        suggestRollback: true,
      }),
      quietFallback,
    );

    expect(result.suggestRollback).toBe(false);

    expect(result.answer).toBe('Roll back the release now.');
  });
});

describe('ask question routing', () => {
  test('a longer history question is not captured by the chip', () => {
    const result = incidentHistoryAnswer(
      state(),
      'how many incidents should we ignore before rolling back?',
    );

    expect(result).toBeNull();
  });

  test('a count paraphrase uses room history', () => {
    const result = incidentHistoryAnswer(
      state(),
      'count the incidents in this room',
    );

    expect(result?.answer).toContain('No incidents have occurred');

    expect(result?.suggestRollback).toBe(false);
  });

  test('a mixed history and spike question is not forced into one script', () => {
    const asked =
      'How many incidents have occurred, and why might errors spike?';

    expect(incidentHistoryAnswer(state(), asked)).toBeNull();

    expect(spikeAnswer(state(), asked, quietRates)).toBeNull();
  });

  test('a chart question that mentions a spike is not the spike script', () => {
    const result = spikeAnswer(
      state({ release: badDeployRelease }),
      'The chart says errors spike but p95 looks flat. Is the window stale?',
      hotRates,
    );

    expect(result).toBeNull();
  });

  test('why errors are climbing is the spike answer', () => {
    const result = spikeAnswer(state(), 'why are errors climbing', quietRates);

    expect(result?.answer).toContain('checkout rejected the payment');

    expect(result?.suggestRollback).toBe(false);
  });

  test('a curly apostrophe still asks about the open incident', () => {
    const result = incidentQuestionAnswer(
      state({
        incident: openIncident(),
        release: badDeployRelease,
      }),
      'what’s wrong with this incident?',
      hotRates,
    );

    expect(result?.answer).toContain('Checkout 5xx');

    expect(result?.suggestRollback).toBe(true);
  });

  test('what broke is the open incident, not a model detour', () => {
    const result = incidentQuestionAnswer(
      state({
        incident: openIncident(),
        release: badDeployRelease,
      }),
      'What broke?',
      hotRates,
    );

    expect(result?.answer).toContain('Checkout 5xx');

    expect(result?.suggestRollback).toBe(true);
  });

  test('should we roll back follows the live release', () => {
    const result = rollbackQuestionAnswer(
      state({ release: badDeployRelease }),
      'Should we roll back?',
      hotRates,
    );

    expect(result?.suggestRollback).toBe(true);

    expect(result?.answer).toContain(badDeployRelease);
  });

  test('when should we roll back stays quiet on the healthy release', () => {
    const result = rollbackQuestionAnswer(
      state(),
      'When should we roll back?',
      quietRates,
    );

    expect(result?.suggestRollback).toBe(false);

    expect(result?.answer).toContain(healthyRelease);
  });

  test('what release is live names the release', () => {
    const result = releaseQuestionAnswer(state(), 'What release is live?');

    expect(result?.answer).toContain(healthyRelease);

    expect(result?.suggestRollback).toBe(false);
  });

  test('the room watch chip is not a scripted answer', () => {
    expect(
      incidentHistoryAnswer(state(), 'What does this room watch?'),
    ).toBeNull();

    expect(
      spikeAnswer(state(), 'What does this room watch?', quietRates),
    ).toBeNull();

    expect(
      incidentQuestionAnswer(state(), 'What does this room watch?', quietRates),
    ).toBeNull();
  });
});

import { getAgentByName } from 'agents';
import { healthyRelease } from '@pager/common';
import type { RoomState } from '@pager/common';
import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep } from 'cloudflare:workers';
import {
  answerWithModel,
  askFallback,
  workersAiReplySchema,
} from './room/ask.ts';
import type { AskTrafficRates } from './room/ask.ts';
import type { Room } from './room/room.ts';
import {
  workflowApprovalNote,
  workflowDecisionNote,
} from './room/workflowNote.ts';

export interface IncidentWorkflowParams {
  incidentId: string;
  roomId: string;
}

interface WorkflowDecision {
  answer: string;
  releaseVersion: number;
  suggestRollback: boolean;
}

interface WorkflowMemory {
  rates: AskTrafficRates;
  state: RoomState;
}

const watchWindow = '10 seconds';
const decideQuestion =
  'The incident is still open. Read room memory and decide whether to roll back.';

function roomStub(env: Env, roomId: string) {
  return getAgentByName<Env, Room>(env.Room, roomId);
}

function closedDecision(
  releaseVersion: number,
  answer: string,
): WorkflowDecision {
  return {
    answer,
    releaseVersion,
    suggestRollback: false,
  };
}

async function rememberIncident(
  env: Env,
  roomId: string,
  incidentId: string,
): Promise<{ incidentId: string }> {
  const room = await roomStub(env, roomId);
  await room.noteWorkflow(
    incidentId,
    'start',
    'Workflow started. It will read room memory, ask Llama 3.3, and coordinate a roll back if the fault is still open.',
  );
  return { incidentId };
}

async function modelDecision(
  env: Env,
  memory: WorkflowMemory,
): Promise<WorkflowDecision> {
  const reply = await answerWithModel(
    {
      async run(model, input) {
        const parsed = workersAiReplySchema.safeParse(
          await env.AI.run(model, input),
        );
        if (!parsed.success) {
          throw new Error('Workers AI reply was not text');
        }

        return parsed.data;
      },
    },
    memory.state,
    memory.rates,
    decideQuestion,
  );
  return {
    answer: reply.answer,
    releaseVersion: memory.state.releaseVersion,
    suggestRollback: reply.suggestRollback,
  };
}

async function askLlama(
  env: Env,
  roomId: string,
  incidentId: string,
): Promise<WorkflowDecision> {
  const room = await roomStub(env, roomId);
  const memory = await room.workflowContext();
  const incident = memory.state.incident;
  const stillOpen =
    incident !== null &&
    incident.id === incidentId &&
    memory.state.release !== healthyRelease;
  if (!stillOpen) {
    return closedDecision(
      memory.state.releaseVersion,
      'Room memory shows this incident is already clear.',
    );
  }

  const fallback = askFallback(memory.state, memory.rates);
  try {
    return await modelDecision(env, memory);
  } catch {
    return {
      answer: fallback.answer,
      releaseVersion: memory.state.releaseVersion,
      suggestRollback: fallback.suggestRollback,
    };
  }
}

async function coordinateRollback(
  env: Env,
  roomId: string,
  incidentId: string,
  decision: WorkflowDecision,
): Promise<{ applied: boolean }> {
  const room = await roomStub(env, roomId);
  const waiting = (await room.workflowContext()).state.awaitApproval;
  if (decision.suggestRollback && waiting) {
    await room.noteWorkflow(incidentId, 'decision', workflowApprovalNote());
    return { applied: false };
  }

  if (!decision.suggestRollback) {
    await room.noteWorkflow(
      incidentId,
      'decision',
      workflowDecisionNote(false),
    );
    return { applied: false };
  }

  const result = await room.rollback({
    expectedReleaseVersion: decision.releaseVersion,
    idempotencyKey: `workflow:${incidentId}`,
  });
  if (!result.applied) {
    await room.noteWorkflow(
      incidentId,
      'decision',
      'Workflow asked Llama 3.3 to roll back. The room had already moved on.',
    );
  }

  return { applied: result.applied };
}

export class IncidentWorkflow extends WorkflowEntrypoint<
  Env,
  IncidentWorkflowParams
> {
  override async run(
    event: Readonly<WorkflowEvent<IncidentWorkflowParams>>,
    step: WorkflowStep,
  ): Promise<void> {
    const { incidentId, roomId } = event.payload;

    await step.do('remember the open incident', () =>
      rememberIncident(this.env, roomId, incidentId),
    );
    await step.sleep('watch live traffic', watchWindow);
    const decision = await step.do('ask llama 3.3', () =>
      askLlama(this.env, roomId, incidentId),
    );
    await step.do('coordinate the roll back', () =>
      coordinateRollback(this.env, roomId, incidentId, decision),
    );
  }
}

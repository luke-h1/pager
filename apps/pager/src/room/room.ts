import { Agent, callable, getCurrentAgent } from 'agents';
import type { Connection } from 'agents';
import {
  causeFromDetection,
  healthyRelease,
  parseAskArgs,
  parseAskResult,
  parseBreakItArgs,
  parseBreakItResult,
  parseResolveArgs,
  parseResolveResult,
  parseRollbackArgs,
  parseRollbackResult,
} from '@pager/common';
import type {
  AgentMode,
  AskArgs,
  AskResult,
  BreakItArgs,
  BreakItResult,
  Fault,
  Incident,
  Release,
  ResolveArgs,
  ResolveResult,
  RollbackArgs,
  RollbackResult,
  RoomState,
  ShopEvent,
  TimelineEntry,
} from '@pager/common';
import {
  answerWithModel,
  askFallback,
  workersAiReplySchema,
  incidentHistoryAnswer,
  releaseQuestionAnswer,
  rollbackQuestionAnswer,
  spikeAnswer,
  incidentQuestionAnswer,
} from './ask.ts';
import type { AskTrafficRates } from './ask.ts';
import {
  appendTimeline,
  applyBreak,
  applyMitigate,
  applyResolve,
  applyRollback,
  runIdempotent,
} from './commands.ts';
import { acceptNewEvents, eventsAfter } from './dedupe.ts';
import { Traffic } from './metrics.ts';
import type { IdempotencyRecord } from '../types/commands.ts';
import type { Detection } from '../types/metrics.ts';
import { eventFloorAfterRollback } from '../util/releaseCache.ts';
import {
  closeIncidentWithPostmortem,
  consumeShopSlot,
  ensureRoomSchema,
  insertIncident,
  readEventFloor,
  readIdempotency,
  readPastIncidents,
  readSeenBefore,
  resetShopQuota,
  writeEventFloor,
  writeIdempotency,
  writeIncidentFix,
} from './db.ts';
import { incidentId, incidentSignature } from './incident.ts';
import { recoveryPostmortem } from './postmortem.ts';
import {
  assertRoomWriter,
  isJoiningSpectator,
  joinedAtFromTags,
  joinedTag,
  nextLeader,
  runAsWriter,
} from './presence.ts';
import { emptyRoom } from './state.ts';

interface RoomWorkflowContext {
  rates: AskTrafficRates;
  state: RoomState;
}

export class Room extends Agent<Env, RoomState> {
  override initialState: RoomState = emptyRoom;
  private readonly traffic = new Traffic();
  private flushPending = false;

  override onStart(): void {
    ensureRoomSchema(this.ctx.storage.sql);
    this.setState(this.withHistory(this.state));
  }

  override getConnectionTags(): string[] {
    return [joinedTag(Date.now())];
  }

  override shouldConnectionBeReadonly(): boolean {
    return isJoiningSpectator([...this.getConnections()].length);
  }

  override validateStateChange(
    _nextState: RoomState,
    source: Connection | 'server',
  ): void {
    if (source !== 'server') {
      throw new Error('client state writes are not allowed');
    }
  }

  override onConnect(connection: Connection): void {
    this.recordPresence(connection);
  }

  override onClose(connection: Connection): void {
    this.recordPresence(connection);
  }

  currentRelease(): Release {
    return this.state.release;
  }

  takeShopSlot(): boolean {
    return consumeShopSlot(this.ctx.storage.sql, Date.now());
  }

  async ingest(events: ShopEvent[]): Promise<void> {
    const fresh = eventsAfter(
      acceptNewEvents(this.ctx.storage.sql, events, Date.now()),
      readEventFloor(this.ctx.storage.sql),
    );
    for (const event of fresh) {
      this.traffic.record(event);
    }

    if (fresh.length > 0) {
      this.publishMetrics(Date.now());
    }

    const now = Date.now();
    if (this.state.incident === null) {
      const found = this.traffic.detect(now);
      if (found !== null) {
        this.openIncident(found, now);
      }
    } else if (
      this.state.release === healthyRelease &&
      this.traffic.recovered(now)
    ) {
      this.resolveIncident(this.state.incident.id, now);
    }

    const incident = this.state.incident;
    if (incident !== null && incident.status === 'open') {
      await this.startWorkflow(incident.id);
    }
  }

  async flushMetrics(): Promise<void> {
    this.flushPending = false;
    this.publishMetrics(Date.now());
  }

  private requireWriter(): void {
    const { connection } = getCurrentAgent<Room>();
    if (connection === undefined) {
      return;
    }

    assertRoomWriter(this.isConnectionReadonly(connection));
  }

  @callable()
  breakIt(args: BreakItArgs): BreakItResult {
    this.requireWriter();
    const input = parseBreakItArgs(args);
    const agent = input.agent ?? 'off';
    const payload = JSON.stringify({ agent, kind: input.kind });
    return runIdempotent(
      this.readCall(input.idempotencyKey, parseBreakItResult),
      record => {
        this.writeCall(
          input.idempotencyKey,
          'breakIt',
          payload,
          JSON.stringify(record.result),
        );
      },
      'breakIt',
      payload,
      () => this.breakRelease(input.kind, Date.now(), agent),
    );
  }

  @callable()
  rollback(args: RollbackArgs): RollbackResult {
    this.requireWriter();
    const input = parseRollbackArgs(args);
    const payload = JSON.stringify({
      expectedReleaseVersion: input.expectedReleaseVersion,
    });
    return runIdempotent(
      this.readCall(input.idempotencyKey, parseRollbackResult),
      record => {
        this.writeCall(
          input.idempotencyKey,
          'rollback',
          payload,
          JSON.stringify(record.result),
        );
      },
      'rollback',
      payload,
      () => this.rollbackRelease(input.expectedReleaseVersion, Date.now()),
    );
  }

  @callable()
  resolve(args: ResolveArgs): ResolveResult {
    this.requireWriter();
    const input = parseResolveArgs(args);
    const payload = JSON.stringify({ incidentId: input.incidentId });
    return runIdempotent(
      this.readCall(input.idempotencyKey, parseResolveResult),
      record => {
        this.writeCall(
          input.idempotencyKey,
          'resolve',
          payload,
          JSON.stringify(record.result),
        );
      },
      'resolve',
      payload,
      () => this.resolveIncident(input.incidentId, Date.now()),
    );
  }

  @callable()
  async ask(args: AskArgs): Promise<AskResult> {
    this.requireWriter();
    const input = parseAskArgs(args);
    const payload = JSON.stringify({ text: input.text });
    const stored = this.readCall(input.idempotencyKey, parseAskResult);
    if (stored !== null) {
      if (stored.method !== 'ask' || stored.payload !== payload) {
        throw new Error('idempotency key reused');
      }

      return stored.result;
    }

    const result = await this.answerAsk(input.text);
    this.writeCall(
      input.idempotencyKey,
      'ask',
      payload,
      JSON.stringify(result),
    );
    return result;
  }

  private publishMetrics(now: number): void {
    const frame = this.traffic.frame(now, this.state.release);
    if (frame !== null) {
      this.broadcast(JSON.stringify(frame));
      return;
    }

    if (this.traffic.needsFlush(now) && !this.flushPending) {
      this.flushPending = true;
      void this.schedule(1, 'flushMetrics');
    }
  }

  private openIncident(found: Detection, now: number): void {
    const signature = incidentSignature(
      found.route,
      found.status,
      found.errorName,
    );
    const previous = readSeenBefore(this.ctx.storage.sql, signature);
    const id = incidentId(this.name, signature, now);
    const cause = causeFromDetection(found);
    const incident: Incident = {
      id,
      seenBefore: previous,
      signature,
      startedAt: now,
      status: 'open',
      summary: cause,
    };
    insertIncident(this.ctx.storage.sql, id, signature, now, cause);

    const entry: TimelineEntry = {
      at: now,
      author: 'pager',
      id: `${id}:open`,
      incidentId: id,
      kind: 'system',
      text:
        previous === null
          ? `Incident opened. ${cause}`
          : `Incident opened. ${cause} Seen before - last fix was ${previous.fix}`,
    };
    this.setState(
      this.withHistory({
        ...this.state,
        incident,
        timeline: appendTimeline(this.state.timeline, entry),
      }),
    );
  }

  workflowContext(): RoomWorkflowContext {
    return {
      rates: this.traffic.rates(Date.now()),
      state: this.state,
    };
  }

  noteWorkflow(openId: string, noteId: string, text: string): void {
    const id = `${openId}:workflow:${noteId}`;
    if (this.state.timeline.some(entry => entry.id === id)) {
      return;
    }

    const entry: TimelineEntry = {
      at: Date.now(),
      author: 'pager',
      id,
      incidentId: openId,
      kind: 'pager',
      text,
    };
    this.setState({
      ...this.state,
      timeline: appendTimeline(this.state.timeline, entry),
    });
  }

  private async startWorkflow(id: string): Promise<void> {
    try {
      await this.env.INCIDENT_WORKFLOW.create({
        id,
        params: { incidentId: id, roomId: this.name },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.toLowerCase().includes('already')) {
        return;
      }

      console.error('incident workflow create failed', id, message);
    }
  }

  private breakRelease(
    kind: Fault,
    now: number,
    agent: AgentMode,
  ): BreakItResult {
    const outcome = applyBreak(this.state, kind, now);
    this.setState(
      this.withHistory({
        ...outcome.state,
        awaitApproval: agent === 'approve',
      }),
    );
    return outcome.result;
  }

  private rollbackRelease(
    expectedReleaseVersion: number,
    now: number,
  ): RollbackResult {
    const outcome = applyRollback(this.state, expectedReleaseVersion, now);
    if (!outcome.applied) {
      return { applied: false, state: outcome.state };
    }

    writeEventFloor(this.ctx.storage.sql, eventFloorAfterRollback(now));
    this.traffic.reset();
    resetShopQuota(this.ctx.storage.sql, now);

    let next = outcome.state;
    const open = next.incident;
    if (open !== null) {
      writeIncidentFix(this.ctx.storage.sql, open.id, outcome.written.text);
      next = applyMitigate(next, open.id, now);
    }

    next = this.withHistory({ ...next, awaitApproval: false });
    this.setState(next);
    return { applied: true, state: next };
  }

  private resolveIncident(id: string, now: number): ResolveResult {
    const open = this.state.incident;
    if (open === null || open.id !== id) {
      return { status: 'resolved' };
    }

    const postmortem = recoveryPostmortem(open.summary, this.state.release);
    closeIncidentWithPostmortem(this.ctx.storage.sql, id, postmortem, now);
    const next = applyResolve(this.state, id, now, postmortem);
    if (next !== this.state) {
      this.setState(this.withHistory(next));
    }

    return { status: 'resolved' };
  }

  private withHistory(state: RoomState): RoomState {
    return {
      ...state,
      pastIncidents: readPastIncidents(this.ctx.storage.sql),
    };
  }

  private async answerAsk(text: string): Promise<AskResult> {
    const rates = this.traffic.rates(Date.now());
    const history = incidentHistoryAnswer(this.state, text);
    if (history !== null) {
      return history;
    }

    const spike = spikeAnswer(this.state, text, rates);
    if (spike !== null) {
      return spike;
    }

    const incidentQuestion = incidentQuestionAnswer(this.state, text, rates);
    if (incidentQuestion !== null) {
      return incidentQuestion;
    }

    const rollback = rollbackQuestionAnswer(this.state, text, rates);
    if (rollback !== null) {
      return rollback;
    }

    const release = releaseQuestionAnswer(this.state, text);
    if (release !== null) {
      return release;
    }

    try {
      return await answerWithModel(
        {
          run: async (model, input) => {
            const parsed = workersAiReplySchema.safeParse(
              await this.env.AI.run(model, input),
            );
            if (!parsed.success) {
              throw new Error('Workers AI reply was not text');
            }

            return parsed.data;
          },
        },
        this.state,
        rates,
        text,
      );
    } catch {
      return askFallback(this.state, rates);
    }
  }

  private recordPresence(connection: Connection): void {
    runAsWriter(
      this.isConnectionReadonly(connection),
      value => {
        this.setConnectionReadonly(connection, value);
      },
      () => {
        this.syncPresence();
      },
    );
  }

  private syncPresence(): void {
    const connections = [...this.getConnections()];
    const leaderId = nextLeader(
      this.state.leaderId,
      connections.map(connection => ({
        id: connection.id,
        joinedAt: joinedAtFromTags(connection.tags),
      })),
    );
    if (
      leaderId === this.state.leaderId &&
      connections.length === this.state.participants
    ) {
      return;
    }

    this.setState({
      ...this.state,
      leaderId,
      participants: connections.length,
    });
  }

  private readCall<T>(
    key: string,
    parse: (json: string) => T,
  ): IdempotencyRecord<T> | null {
    return readIdempotency(this.ctx.storage.sql, key, parse);
  }

  private writeCall(
    key: string,
    method: string,
    payload: string,
    resultJson: string,
  ): void {
    writeIdempotency(
      this.ctx.storage.sql,
      key,
      method,
      payload,
      resultJson,
      Date.now(),
    );
  }
}

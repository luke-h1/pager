import type { Fault, Release } from './release';
import type { IncidentStatus, RoomState } from './room';

export const agentModes = ['off', 'watch', 'approve'] as const;

export type AgentMode = (typeof agentModes)[number];

export interface BreakItArgs {
  agent: AgentMode;
  idempotencyKey: string;
  kind: Fault;
}

export interface BreakItResult {
  release: Release;
  releaseVersion: number;
}

export interface RollbackArgs {
  expectedReleaseVersion: number;
  idempotencyKey: string;
}

export interface RollbackResult {
  applied: boolean;
  state: RoomState;
}

export interface AskArgs {
  idempotencyKey: string;
  text: string;
}

export interface AskResult {
  answer: string;
  suggestRollback: boolean;
}

export interface ResolveArgs {
  idempotencyKey: string;
  incidentId: string;
}

export interface ResolveResult {
  status: IncidentStatus;
}

export interface RpcOk<T> {
  ok: true;
  value: T;
}

export interface RpcError {
  message: string;
  ok: false;
}

export type RpcResult<T> = RpcError | RpcOk<T>;

import type { Release } from './release';

export const incidentStatuses = ['open', 'mitigated', 'resolved'] as const;

export type IncidentStatus = (typeof incidentStatuses)[number];

export interface SeenBefore {
  fix: string;
  summary: string;
}

export interface Incident {
  id: string;
  seenBefore: SeenBefore | null;
  signature: string;
  startedAt: number;
  status: IncidentStatus;
  summary: string | null;
}

export const timelineKinds = ['human', 'pager', 'system'] as const;

export type TimelineKind = (typeof timelineKinds)[number];

export interface TimelineEntry {
  at: number;
  author: string;
  id: string;
  incidentId: string | null;
  kind: TimelineKind;
  text: string;
}

export interface PastIncident {
  fix: string | null;
  id: string;
  postmortem: string | null;
  startedAt: number;
  status: IncidentStatus;
  summary: string | null;
}

export interface RoomState {
  awaitApproval: boolean;
  incident: Incident | null;
  leaderId: string | null;
  participants: number;
  pastIncidents: PastIncident[];
  release: Release;
  releaseVersion: number;
  timeline: TimelineEntry[];
}

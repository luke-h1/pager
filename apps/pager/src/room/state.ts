import { healthyRelease } from '@pager/common';
import type { RoomState } from '@pager/common';

export const emptyRoom: RoomState = {
  awaitApproval: false,
  incident: null,
  leaderId: null,
  participants: 0,
  pastIncidents: [],
  release: healthyRelease,
  releaseVersion: 0,
  timeline: [],
};

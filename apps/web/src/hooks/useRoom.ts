'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAgent } from 'agents/react';
import {
  askClientError,
  badDeployRelease,
  parseMetricsMessage,
  shopRoutes,
  type AgentMode,
  type AskResult,
  type BreakItResult,
  type Fault,
  type MetricsBucket,
  type RollbackResult,
  type RoomState,
  type ShopRoute,
} from '@pager/common';
import { appendBucket } from '@src/util/metricsWindow.ts';
import { toast } from 'sonner';
import { z } from 'zod';

export type RoomConnection = 'connecting' | 'live' | 'offline';

export interface TrafficTick {
  at: number;
  ms: number;
  route: ShopRoute;
  status: number;
}

export interface RoomClient {
  ask: (text: string) => Promise<AskResult>;
  buckets: MetricsBucket[];
  breakIt: (kind: Fault, agent?: AgentMode) => Promise<boolean>;
  cancelBreak: () => void;
  confirmingBreak: boolean;
  connection: RoomConnection;
  requestBreak: () => void;
  rollback: () => Promise<boolean>;
  spectator: boolean;
  state: RoomState | undefined;
  trafficLog: TrafficTick[];
}

const trafficIntervalMs = 1000;
const trafficLogCap = 40;

function nextRoute(step: number, broken: boolean): ShopRoute {
  if (broken) {
    return step % 3 === 0 ? '/products' : '/checkout';
  }

  return shopRoutes[step % shopRoutes.length] ?? '/products';
}

export function useRoom(roomId: string): RoomClient {
  const [buckets, setBuckets] = useState<MetricsBucket[]>([]);
  const [confirmingBreak, setConfirmingBreak] = useState(false);
  const [connection, setConnection] = useState<RoomConnection>('connecting');
  const [spectator, setSpectator] = useState(false);
  const [trafficLog, setTrafficLog] = useState<TrafficTick[]>([]);

  const agent = useAgent<RoomState>({
    agent: 'Room',
    name: roomId,
    onClose: () => {
      setConnection('offline');
    },
    onError: () => {
      setConnection('offline');
    },
    onMessage: event => {
      const text = z.string().safeParse(event.data);
      if (!text.success) {
        return;
      }

      const message = parseMetricsMessage(text.data);
      if (message === null) {
        return;
      }

      setBuckets(current => appendBucket(current, message.bucket));
    },
    onOpen: () => {
      setConnection('live');
    },
    onStateUpdateError: () => {
      setSpectator(true);
    },
  });

  const releaseRef = useRef(agent.state?.release);

  useEffect(() => {
    releaseRef.current = agent.state?.release;
  }, [agent.state?.release]);

  useEffect(() => {
    if (connection !== 'live' || spectator) {
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let step = 0;

    const tick = async () => {
      if (cancelled || inFlight) {
        return;
      }

      inFlight = true;
      const route = nextRoute(step, releaseRef.current === badDeployRelease);
      step += 1;
      const started = performance.now();

      try {
        const response = await fetch(
          `/room/${encodeURIComponent(roomId)}/shop${route}`,
          {
            cache: 'no-store',
            method: 'GET',
          },
        );
        const ms = Math.round(performance.now() - started);
        setTrafficLog(current =>
          [
            {
              at: Date.now(),
              ms,
              route,
              status: response.status,
            },
            ...current,
          ].slice(0, trafficLogCap),
        );
      } catch {
        const ms = Math.round(performance.now() - started);
        setTrafficLog(current =>
          [
            {
              at: Date.now(),
              ms,
              route,
              status: 0,
            },
            ...current,
          ].slice(0, trafficLogCap),
        );
      } finally {
        inFlight = false;
      }
    };

    void tick();
    const timer = window.setInterval(() => {
      void tick();
    }, trafficIntervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [connection, roomId, spectator]);

  const requestBreak = useCallback(() => {
    setConfirmingBreak(true);
  }, []);

  const cancelBreak = useCallback(() => {
    setConfirmingBreak(false);
  }, []);

  const breakIt = useCallback(
    async (kind: Fault, mode: AgentMode = 'off') => {
      setConfirmingBreak(false);
      try {
        await agent.call<BreakItResult>('breakIt', [
          {
            agent: mode,
            idempotencyKey: crypto.randomUUID(),
            kind,
          },
        ]);
        toast.success('Bad version released', {
          description: 'Error rate should climb under traffic.',
        });
        return true;
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Could not break the release';
        toast.error('Release failed', { description: message });
        return false;
      }
    },
    [agent],
  );

  const rollback = useCallback(async () => {
    const version = agent.state?.releaseVersion;
    if (version === undefined) {
      toast.error('Roll back failed', {
        description: 'Room state is not ready yet.',
      });
      return false;
    }

    try {
      const result = await agent.call<RollbackResult>('rollback', [
        {
          expectedReleaseVersion: version,
          idempotencyKey: crypto.randomUUID(),
        },
      ]);
      if (!result.applied) {
        toast.error('Roll back skipped', {
          description: 'Release already healthy, or version changed.',
        });
        return false;
      }

      toast.success('Release rolled back', {
        description: 'Incident closed. Shop traffic should recover.',
      });
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not roll back';
      toast.error('Roll back failed', { description: message });
      return false;
    }
  }, [agent]);

  const ask = useCallback(
    async (text: string) => {
      try {
        return await agent.call<AskResult>('ask', [
          {
            idempotencyKey: crypto.randomUUID(),
            text,
          },
        ]);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Could not ask';
        toast.error('Ask failed', { description: askClientError(message) });
        throw error;
      }
    },
    [agent],
  );

  return useMemo(
    () => ({
      ask,
      buckets,
      breakIt,
      cancelBreak,
      confirmingBreak,
      connection,
      requestBreak,
      rollback,
      spectator,
      state: agent.state,
      trafficLog,
    }),
    [
      agent.state,
      ask,
      breakIt,
      buckets,
      cancelBreak,
      confirmingBreak,
      connection,
      requestBreak,
      rollback,
      spectator,
      trafficLog,
    ],
  );
}

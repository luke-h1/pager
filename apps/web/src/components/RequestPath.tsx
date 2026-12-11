'use client';

import { useState, type ReactNode } from 'react';
import { create, props } from '@stylexjs/stylex';
import type { MetricsBucket, ShopEvent } from '@pager/common';
import type { TrafficTick } from '@src/hooks/useRoom.ts';
import { tokens } from '../styles/tokens.stylex.ts';

interface RequestPathProps {
  buckets: readonly MetricsBucket[];
  roomId: string;
  trafficLog: readonly TrafficTick[];
}

const hops = [
  'browser',
  'web',
  'pager',
  'shop',
  'Room ingest',
  'metrics WS',
] as const;

function reconstructEvent(roomId: string, tick: TrafficTick): ShopEvent {
  const failed = tick.status >= 500 || tick.status === 0;
  const exceptions = !failed
    ? []
    : tick.route === '/checkout'
      ? [
          {
            message: 'checkout rejected the payment',
            name: 'CheckoutFailed',
          },
        ]
      : [
          {
            message: 'shop returned an error',
            name: 'ShopError',
          },
        ];

  return {
    eventId: 'browser-reconstructed',
    eventTimestamp: tick.at,
    exceptions,
    firstLogLine: null,
    outcome: failed ? 'exception' : 'ok',
    roomId,
    route: tick.route,
    status: tick.status === 0 ? 500 : tick.status,
    wallTimeMs: tick.ms,
  };
}

function statusLabel(status: number): string {
  if (status === 0) {
    return 'ERR';
  }

  return String(status);
}

function CodeBlock({
  children,
  label,
}: {
  children: string;
  label: string;
}): ReactNode {
  return (
    <div {...props(styles.codeWrap)}>
      <div {...props(styles.codeLabel)}>{label}</div>
      <pre {...props(styles.code)}>
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function RequestPath({ buckets, roomId, trafficLog }: RequestPathProps) {
  const [openEvent, setOpenEvent] = useState(false);
  const [openMetrics, setOpenMetrics] = useState(false);
  const latest = trafficLog[0];
  const latestBucket = buckets.at(-1);
  const fault =
    latest !== undefined && (latest.status >= 500 || latest.status === 0);
  const eventJson =
    latest === undefined
      ? null
      : JSON.stringify(reconstructEvent(roomId, latest), null, 2);
  const metricsJson =
    latestBucket === undefined ? null : JSON.stringify(latestBucket, null, 2);

  return (
    <div {...props(styles.panel)}>
      <ol {...props(styles.hopStrip)} aria-label='Request path hops'>
        {hops.map((hop, index) => (
          <li key={hop} {...props(styles.hopItem)}>
            <span {...props(styles.hopArrow)} aria-hidden='true'>
              {index > 0 ? '→' : ''}
            </span>
            <span
              {...props(
                styles.hop,
                fault && (hop === 'shop' || hop === 'Room ingest')
                  ? styles.hopFault
                  : latest !== undefined && hop === 'browser'
                    ? styles.hopLive
                    : null,
              )}
            >
              {hop}
            </span>
          </li>
        ))}
      </ol>

      <div {...props(styles.log)}>
        <div {...props(styles.logHead)}>
          <span>Simulated traffic</span>
          <span {...props(styles.logMeta)}>
            {trafficLog.length === 0
              ? 'waiting'
              : `${trafficLog.length} req · 1s interval`}
          </span>
        </div>
        <ul {...props(styles.logList)}>
          {trafficLog.length === 0 ? (
            <li {...props(styles.emptyRow)}>No shop requests yet.</li>
          ) : (
            trafficLog.map(tick => (
              <li key={`${tick.at}-${tick.route}`} {...props(styles.logRow)}>
                <span {...props(styles.logTime)}>
                  {new Date(tick.at).toLocaleTimeString()}
                </span>
                <span {...props(styles.logMethod)}>GET</span>
                <span {...props(styles.logPath)}>
                  /room/{roomId}/shop{tick.route}
                </span>
                <span
                  {...props(
                    styles.logStatus,
                    tick.status >= 500 || tick.status === 0
                      ? styles.logStatusFault
                      : styles.logStatusOk,
                  )}
                >
                  {statusLabel(tick.status)}
                </span>
                <span {...props(styles.logMs)}>{tick.ms}ms</span>
              </li>
            ))
          )}
        </ul>
      </div>

      <div {...props(styles.blocks)}>
        <button
          type='button'
          {...props(styles.toggle)}
          aria-expanded={openEvent}
          onClick={() => {
            setOpenEvent(value => !value);
          }}
        >
          <span {...props(styles.toggleName)}>ShopEvent</span>
          <span {...props(styles.toggleHint)}>
            {openEvent ? 'hide' : 'show'} · reconstructed from browser RTT
          </span>
        </button>
        {openEvent && eventJson !== null ? (
          <CodeBlock label='application/json'>{eventJson}</CodeBlock>
        ) : null}
        {openEvent && eventJson === null ? (
          <p {...props(styles.empty)}>Waiting for the first tick.</p>
        ) : null}

        <button
          type='button'
          {...props(styles.toggle)}
          aria-expanded={openMetrics}
          onClick={() => {
            setOpenMetrics(value => !value);
          }}
        >
          <span {...props(styles.toggleName)}>MetricsBucket</span>
          <span {...props(styles.toggleHint)}>
            {openMetrics ? 'hide' : 'show'} · from Room WebSocket
          </span>
        </button>
        {openMetrics && metricsJson !== null ? (
          <CodeBlock label='ws metrics'>{metricsJson}</CodeBlock>
        ) : null}
        {openMetrics && metricsJson === null ? (
          <p {...props(styles.empty)}>No metrics frame yet.</p>
        ) : null}
      </div>
    </div>
  );
}

const styles = create({
  panel: {
    display: 'flex',
    flex: '1',
    flexDirection: 'column',
    gap: tokens.space16,
    minWidth: 0,
  },
  hopStrip: {
    display: 'grid',
    gap: tokens.space8,
    gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))',
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  hopItem: {
    alignItems: 'center',
    display: 'flex',
    gap: tokens.space4,
    minWidth: 0,
  },
  hopArrow: {
    color: tokens.colorSubtle,
    flex: '0 0 1ch',
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    textAlign: 'center',
  },
  hop: {
    alignItems: 'center',
    backgroundColor: tokens.colorPaper,
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusControl,
    borderStyle: 'solid',
    borderWidth: 1,
    color: tokens.colorMuted,
    display: 'flex',
    flex: '1',
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    gap: tokens.space4,
    letterSpacing: '0.02em',
    minWidth: 0,
    paddingBlock: tokens.space4,
    paddingInline: tokens.space8,
  },
  hopLive: {
    backgroundColor: tokens.colorHealthySoft,
    borderColor: tokens.colorHealthy,
    color: tokens.colorHealthy,
  },
  hopFault: {
    backgroundColor: tokens.colorFaultSoft,
    borderColor: tokens.colorFault,
    color: tokens.colorFault,
  },
  log: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space8,
    minHeight: 0,
  },
  logHead: {
    alignItems: 'baseline',
    color: tokens.colorInk,
    display: 'flex',
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    fontWeight: 500,
    justifyContent: 'space-between',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  },
  logMeta: {
    color: tokens.colorSubtle,
    fontWeight: 400,
    textTransform: 'none',
  },
  logList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
    height: '140px',
    listStyle: 'none',
    margin: 0,
    overflowY: 'auto',
    padding: 0,
  },
  logRow: {
    alignItems: 'center',
    borderBottomColor: tokens.colorLine,
    borderBottomStyle: 'solid',
    borderBottomWidth: 1,
    display: 'grid',
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    gap: tokens.space8,
    gridTemplateColumns: 'auto auto 1fr auto auto',
    paddingBlock: tokens.space8,
    ':last-child': {
      borderBottomWidth: 0,
    },
  },
  logTime: {
    color: tokens.colorSubtle,
  },
  logMethod: {
    color: tokens.colorMuted,
    fontWeight: 600,
  },
  logPath: {
    color: tokens.colorInk,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  logStatus: {
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
  },
  logStatusOk: {
    color: tokens.colorHealthy,
  },
  logStatusFault: {
    color: tokens.colorFault,
  },
  logMs: {
    color: tokens.colorSubtle,
    fontVariantNumeric: 'tabular-nums',
    minWidth: '3.5ch',
    textAlign: 'right',
  },
  blocks: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space8,
    marginTop: 'auto',
  },
  toggle: {
    alignItems: 'flex-start',
    backgroundColor: 'transparent',
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusControl,
    borderStyle: 'solid',
    borderWidth: 1,
    color: tokens.colorInk,
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    gap: tokens.space4,
    paddingBlock: tokens.space8,
    paddingInline: tokens.space12,
    textAlign: 'left',
    transitionDuration: tokens.durationFast,
    transitionProperty: 'transform',
    transitionTimingFunction: tokens.easeOut,
    width: '100%',
    ':active': {
      transform: 'scale(0.99)',
    },
    '@media (prefers-reduced-motion: reduce)': {
      transitionDuration: '0ms',
    },
  },
  toggleName: {
    fontWeight: 600,
  },
  toggleHint: {
    color: tokens.colorSubtle,
    fontWeight: 400,
    lineHeight: tokens.lineHeightBody,
  },
  codeWrap: {
    backgroundColor: tokens.colorPaperDark,
    borderRadius: tokens.radiusControl,
    color: tokens.colorInkDark,
    overflow: 'hidden',
  },
  codeLabel: {
    borderBottomColor: 'rgba(243, 244, 246, 0.08)',
    borderBottomStyle: 'solid',
    borderBottomWidth: 1,
    color: tokens.colorSubtle,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    letterSpacing: '0.04em',
    paddingBlock: tokens.space8,
    paddingInline: tokens.space12,
    textTransform: 'uppercase',
  },
  code: {
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
    maxHeight: '220px',
    overflow: 'auto',
    padding: tokens.space12,
    whiteSpace: 'pre',
  },
  empty: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
  },
  emptyRow: {
    color: tokens.colorMuted,
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    listStyle: 'none',
    paddingBlock: tokens.space8,
  },
});

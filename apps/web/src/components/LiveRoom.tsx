'use client';

import { useState } from 'react';
import { create, props } from '@stylexjs/stylex';
import { ActionButtons } from '@src/components/ActionButtons.tsx';
import { AskField } from '@src/components/AskField.tsx';
import { ConfirmBreakModal } from '@src/components/ConfirmBreakModal.tsx';
import { MetricsChart } from '@src/components/MetricsChart.tsx';
import { Postmortem } from '@src/components/Postmortem.tsx';
import { RequestPath } from '@src/components/RequestPath.tsx';
import { roomStyles } from '@src/components/room.styles.ts';
import { Timeline } from '@src/components/Timeline.tsx';
import { useRoom } from '@src/hooks/useRoom';
import { tokens } from '../styles/tokens.stylex.ts';

interface LiveRoomProps {
  roomId: string;
}

export function LiveRoom({ roomId }: LiveRoomProps) {
  const room = useRoom(roomId);
  const [faultOpen, setFaultOpen] = useState(false);
  const [incidentAsk, setIncidentAsk] = useState(0);
  const [awaitApproval, setAwaitApproval] = useState(false);
  const [watchAgentFix, setWatchAgentFix] = useState(false);
  const state = room.state;
  const incident = state?.incident ?? null;
  const incidentOpen = incident !== null && incident.status === 'open';
  const incidentMitigated =
    incident !== null && incident.status === 'mitigated';
  const incidentActive = incidentOpen || incidentMitigated;
  const latestPostmortem =
    state?.pastIncidents.find(entry => entry.postmortem !== null) ?? null;
  const recoveryNotice =
    latestPostmortem?.postmortem !== undefined &&
    latestPostmortem.postmortem !== null
      ? { id: latestPostmortem.id, text: latestPostmortem.postmortem }
      : null;
  const disabled = room.spectator || room.connection !== 'live';
  const showGuide = roomId === 'demo';

  const statusKind =
    room.connection === 'connecting'
      ? 'connecting'
      : room.connection === 'offline'
        ? 'offline'
        : room.spectator
          ? 'watching'
          : incidentActive
            ? 'incident'
            : 'quiet';

  const statusLabel =
    statusKind === 'connecting'
      ? 'Connecting'
      : statusKind === 'offline'
        ? 'Offline'
        : statusKind === 'watching'
          ? 'Watching'
          : incidentMitigated
            ? 'Recovering'
            : statusKind === 'incident'
              ? 'Incident open'
              : 'All clear';

  return (
    <main {...props(liveRoomStyles.shell)}>
      <header {...props(liveRoomStyles.top)}>
        <div {...props(liveRoomStyles.topLeft)}>
          <div {...props(roomStyles.brandRow)}>
            <span>Pager</span>
            <span aria-hidden='true'>/</span>
            <span>War room</span>
          </div>
          <div {...props(liveRoomStyles.titleRow)}>
            <h1 {...props(liveRoomStyles.title)}>{roomId}</h1>
            <div {...props(roomStyles.metaRow)}>
              <span {...props(roomStyles.metaChip)}>
                {state?.release ?? '—'}
              </span>
              <span {...props(roomStyles.metaChip)}>
                {state?.participants ?? 0} here
              </span>
              <span
                {...props(
                  roomStyles.statusPill,
                  statusKind === 'quiet'
                    ? roomStyles.statusHealthy
                    : statusKind === 'incident' || statusKind === 'offline'
                      ? roomStyles.statusOffline
                      : roomStyles.statusWatching,
                )}
                role='status'
              >
                <span {...props(roomStyles.statusDot)} aria-hidden='true' />
                {statusLabel}
              </span>
            </div>
          </div>
        </div>
        <ActionButtons
          disabled={disabled}
          onRollback={room.rollback}
          onShipFault={() => {
            setFaultOpen(true);
          }}
        />
      </header>

      <div
        {...props(liveRoomStyles.incidentSlot)}
        aria-hidden={incidentActive ? undefined : true}
      >
        <div
          {...props(
            liveRoomStyles.incidentBar,
            incidentActive ? null : liveRoomStyles.incidentIdle,
          )}
          role={incidentActive ? 'status' : undefined}
        >
          {incidentActive && incident !== null ? (
            <>
              <span {...props(roomStyles.bandLabel)}>
                {incidentMitigated ? 'Recovering' : 'Active incident'}
              </span>
              <span {...props(liveRoomStyles.incidentCopy)}>
                {incidentMitigated
                  ? `Rollback applied · watching ${state?.release ?? '—'} recover`
                  : `${incident.summary?.trim() || 'Elevated shop errors'} · release ${state?.release ?? '—'}${
                      incident.seenBefore !== null
                        ? ` · Seen before - last fix was ${incident.seenBefore.fix}`
                        : ''
                    }`}
              </span>
              <button
                type='button'
                {...props(liveRoomStyles.askCue)}
                onClick={() => {
                  setIncidentAsk(count => count + 1);
                  document
                    .getElementById('ask-panel')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
              >
                Ask about this incident
              </button>
            </>
          ) : (
            '\u00a0'
          )}
        </div>
      </div>

      <div {...props(liveRoomStyles.body)}>
        <div {...props(liveRoomStyles.ops)}>
          {showGuide ? (
            <section
              {...props(liveRoomStyles.guide)}
              aria-label='How to try this'
            >
              <p {...props(liveRoomStyles.guideLead)}>
                Open{' '}
                <span {...props(liveRoomStyles.guideAction)}>Ship a fault</span>
                , pick a known incident or a random one, then{' '}
                <span {...props(liveRoomStyles.guideAction)}>
                  Ship and watch agent
                </span>{' '}
                to roll it back with no approval, or{' '}
                <span {...props(liveRoomStyles.guideAction)}>
                  Ship and wait for approval
                </span>{' '}
                so the agent waits for you.
              </p>
            </section>
          ) : null}

          <section {...props(liveRoomStyles.panel)}>
            <div {...props(roomStyles.sectionHeader)}>
              <h2 {...props(roomStyles.sectionTitle)}>Rates</h2>
              <span {...props(roomStyles.sectionHint)}>Live window</span>
            </div>
            <MetricsChart buckets={room.buckets} />
          </section>

          {latestPostmortem !== null ? (
            <Postmortem incident={latestPostmortem} />
          ) : null}

          <div {...props(liveRoomStyles.split)}>
            <section
              {...props(liveRoomStyles.panel, liveRoomStyles.panelSurface)}
            >
              <div {...props(roomStyles.sectionHeader)}>
                <h2 {...props(roomStyles.sectionTitle)}>Request path</h2>
                <span {...props(roomStyles.sectionHint)}>Live traffic</span>
              </div>
              <RequestPath
                buckets={room.buckets}
                roomId={roomId}
                trafficLog={room.trafficLog}
              />
            </section>
            <section
              {...props(liveRoomStyles.panel, liveRoomStyles.panelSurface)}
            >
              <div {...props(roomStyles.sectionHeader)}>
                <h2 {...props(roomStyles.sectionTitle)}>Timeline</h2>
                <span {...props(roomStyles.sectionHint)}>Room events</span>
              </div>
              <Timeline entries={state?.timeline ?? []} />
            </section>
          </div>
        </div>

        <aside {...props(liveRoomStyles.askRail)}>
          <AskField
            fill
            disabled={disabled}
            incident={incident}
            incidentAsk={incidentAsk}
            incidentId={incident?.id ?? null}
            incidentOpen={incidentOpen}
            awaitApproval={awaitApproval}
            recoveryNotice={recoveryNotice}
            watchAgentFix={watchAgentFix}
            onAsk={room.ask}
            onAwaitApprovalDone={() => {
              setAwaitApproval(false);
            }}
            onRollback={room.rollback}
            onWatchAgentFixDone={() => {
              setWatchAgentFix(false);
            }}
          />
        </aside>
      </div>

      <ActionButtons
        disabled={disabled}
        onRollback={room.rollback}
        onShipFault={() => {
          setFaultOpen(true);
        }}
        phone
      />

      <ConfirmBreakModal
        open={faultOpen}
        pastIncidents={state?.pastIncidents ?? []}
        onCancel={() => {
          setFaultOpen(false);
        }}
        onShip={(kind, agent) => {
          void room.breakIt(kind, agent).then(ok => {
            setFaultOpen(false);
            if (!ok) {
              return;
            }

            setWatchAgentFix(agent === 'watch');
            setAwaitApproval(agent === 'approve');
          });
        }}
      />
    </main>
  );
}

const liveRoomStyles = create({
  shell: {
    backgroundColor: tokens.colorPaper,
    color: tokens.colorInk,
    display: 'flex',
    flexDirection: 'column',
    fontFamily: tokens.fontSans,
    minHeight: '100dvh',
    paddingBottom: `calc(${tokens.space40} + 4.5rem)`,
    '@media (min-width: 768px)': {
      paddingBottom: 0,
    },
    '@media (min-width: 960px)': {
      height: '100dvh',
      overflow: 'hidden',
      paddingBottom: 0,
    },
  },
  top: {
    alignItems: 'center',
    backgroundColor: tokens.colorSurface,
    borderBottomColor: tokens.colorLine,
    borderBottomStyle: 'solid',
    borderBottomWidth: 1,
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.space12,
    justifyContent: 'space-between',
    paddingBlock: tokens.space12,
    paddingInline: tokens.space16,
    '@media (min-width: 768px)': {
      paddingInline: tokens.space20,
    },
  },
  topLeft: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space4,
    minWidth: 0,
  },
  titleRow: {
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.space12,
  },
  title: {
    fontSize: tokens.fontSizeTitle,
    fontWeight: 600,
    letterSpacing: '-0.02em',
    lineHeight: tokens.lineHeightTitle,
    margin: 0,
  },
  incidentSlot: {
    minHeight: `calc(${tokens.fontSizeLabel} * ${tokens.lineHeightBody} + ${tokens.space8} * 2)`,
  },
  incidentBar: {
    alignItems: 'center',
    backgroundColor: tokens.colorIncidentBand,
    borderBottomColor: tokens.colorIncidentLine,
    borderBottomStyle: 'solid',
    borderBottomWidth: 1,
    color: tokens.colorIncident,
    display: 'flex',
    flexWrap: 'wrap',
    fontSize: tokens.fontSizeLabel,
    gap: tokens.space12,
    lineHeight: tokens.lineHeightBody,
    minHeight: `calc(${tokens.fontSizeLabel} * ${tokens.lineHeightBody} + ${tokens.space8} * 2)`,
    opacity: 1,
    paddingBlock: tokens.space8,
    paddingInline: tokens.space16,
    transitionDuration: tokens.durationFast,
    transitionProperty: 'opacity',
    transitionTimingFunction: tokens.easeOut,
    '@media (min-width: 768px)': {
      paddingInline: tokens.space20,
    },
    '@media (prefers-reduced-motion: reduce)': {
      transitionDuration: '0ms',
    },
  },
  incidentIdle: {
    opacity: 0,
    pointerEvents: 'none',
    visibility: 'hidden',
  },
  incidentCopy: {
    flex: '1',
    minWidth: '12rem',
  },
  body: {
    display: 'flex',
    flex: '1',
    flexDirection: 'column',
    minHeight: 0,
    '@media (min-width: 960px)': {
      flexDirection: 'row',
    },
  },
  ops: {
    display: 'flex',
    flex: '1',
    flexDirection: 'column',
    gap: tokens.space16,
    minWidth: 0,
    overflowY: 'auto',
    paddingBlock: tokens.space16,
    paddingInline: tokens.space16,
    '@media (min-width: 768px)': {
      gap: tokens.space16,
      paddingBlock: tokens.space16,
      paddingInline: tokens.space20,
    },
  },
  askRail: {
    backgroundColor: tokens.colorSurface,
    borderTopColor: tokens.colorLine,
    borderTopStyle: 'solid',
    borderTopWidth: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: '520px',
    minWidth: 0,
    '@media (min-width: 960px)': {
      borderLeftColor: tokens.colorLine,
      borderLeftStyle: 'solid',
      borderLeftWidth: 1,
      borderTopWidth: 0,
      flex: '0 0 440px',
      minHeight: 0,
      overflow: 'hidden',
    },
  },
  guide: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space4,
    maxWidth: '62ch',
  },
  guideLead: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeLabel,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
  },
  guideAction: {
    color: tokens.colorInk,
    fontWeight: 500,
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space12,
    minWidth: 0,
  },
  panelSurface: {
    backgroundColor: tokens.colorSurface,
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusData,
    borderStyle: 'solid',
    borderWidth: 1,
    boxShadow: tokens.shadowCard,
    padding: tokens.space16,
  },
  split: {
    display: 'grid',
    gap: tokens.space12,
    gridTemplateColumns: '1fr',
    minWidth: 0,
    '@media (min-width: 720px)': {
      gridTemplateColumns: '1fr 1fr',
    },
  },
  askCue: {
    backgroundColor: 'transparent',
    borderColor: tokens.colorIncidentLine,
    borderRadius: tokens.radiusControl,
    borderStyle: 'solid',
    borderWidth: 1,
    color: tokens.colorIncident,
    cursor: 'pointer',
    flexShrink: 0,
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeLabel,
    fontWeight: 500,
    marginLeft: 'auto',
    paddingBlock: tokens.space4,
    paddingInline: tokens.space12,
    ':hover': {
      backgroundColor: tokens.colorSurface,
    },
  },
});

'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { create, props } from '@stylexjs/stylex';
import type { AgentMode, Fault, PastIncident } from '@pager/common';
import { tokens } from '../styles/tokens.stylex.ts';

const scenarios = [
  {
    detail: 'CheckoutFailed: checkout rejected the payment on /checkout',
    kind: 'bad-deploy',
    needle: 'checkout rejected the payment',
    title: 'Checkout payment rejected',
  },
  {
    detail: 'Responses on /checkout slower than 2s',
    kind: 'slow-upstream',
    needle: 'slower than 2s',
    title: 'Slow upstream',
  },
  {
    detail: 'TooManyRequests: shop rate limit rejected the request',
    kind: 'rate-limit',
    needle: 'rate limit rejected',
    title: 'Shop rate limit',
  },
] as const satisfies readonly {
  detail: string;
  kind: Fault;
  needle: string;
  title: string;
}[];

type FaultChoice = Fault | 'random';

interface ConfirmBreakModalProps {
  open: boolean;
  pastIncidents: readonly PastIncident[];
  onCancel: () => void;
  onShip: (kind: Fault, agent: AgentMode) => void;
}

function seenFix(
  pastIncidents: readonly PastIncident[],
  needle: string,
): string | null {
  for (let index = pastIncidents.length - 1; index >= 0; index -= 1) {
    const incident = pastIncidents[index];
    if (incident === undefined || incident.fix === null) {
      continue;
    }

    if (
      incident.fix.trim() !== '' &&
      (incident.summary ?? '').toLowerCase().includes(needle)
    ) {
      return incident.fix;
    }
  }

  return null;
}

function pickKind(choice: FaultChoice): Fault {
  if (choice !== 'random') {
    return choice;
  }

  const index = Math.floor(Math.random() * scenarios.length);
  return scenarios[index]?.kind ?? 'bad-deploy';
}

export function ConfirmBreakModal({
  open,
  pastIncidents,
  onCancel,
  onShip,
}: ConfirmBreakModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const [choice, setChoice] = useState<FaultChoice>('random');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }

      return;
    }

    if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      {...props(modalStyles.dialog)}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={event => {
        event.preventDefault();
        onCancel();
      }}
      onClick={event => {
        if (event.target === dialogRef.current) {
          onCancel();
        }
      }}
    >
      <form
        {...props(modalStyles.panel)}
        onSubmit={event => {
          event.preventDefault();
        }}
      >
        <p {...props(modalStyles.eyebrow)}>Bad deploy</p>
        <h2 id={titleId} {...props(modalStyles.title)}>
          Ship a fault
        </h2>
        <p id={bodyId} {...props(modalStyles.body)}>
          Replay a known incident, or let the room pick one at random.
        </p>
        <fieldset {...props(modalStyles.choices)}>
          <legend {...props(modalStyles.legend)}>Choose an incident</legend>
          <label {...props(modalStyles.choice)}>
            <input
              {...props(modalStyles.radio)}
              type='radio'
              name='fault'
              value='random'
              aria-label='Random fault'
              checked={choice === 'random'}
              onChange={() => {
                setChoice('random');
              }}
            />
            <span {...props(modalStyles.choiceCopy)}>
              <span {...props(modalStyles.choiceTitle)}>Random fault</span>
              <span {...props(modalStyles.choiceDetail)}>
                Picks one of the known incidents when you ship it.
              </span>
            </span>
          </label>
          {scenarios.map(scenario => {
            const fix = seenFix(pastIncidents, scenario.needle);
            return (
              <label key={scenario.kind} {...props(modalStyles.choice)}>
                <input
                  {...props(modalStyles.radio)}
                  type='radio'
                  name='fault'
                  value={scenario.kind}
                  aria-label={scenario.title}
                  checked={choice === scenario.kind}
                  onChange={() => {
                    setChoice(scenario.kind);
                  }}
                />
                <span {...props(modalStyles.choiceCopy)}>
                  <span {...props(modalStyles.choiceTitle)}>
                    {scenario.title}
                  </span>
                  <span {...props(modalStyles.choiceDetail)}>
                    {scenario.detail}
                  </span>
                  {fix !== null ? (
                    <span {...props(modalStyles.seen)}>
                      Seen before · last fix was {fix}
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })}
        </fieldset>
        <div {...props(modalStyles.actions)}>
          <button
            type='button'
            {...props(modalStyles.secondary)}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type='button'
            {...props(modalStyles.secondary)}
            onClick={() => {
              onShip(pickKind(choice), 'off');
            }}
          >
            Ship fault
          </button>
          <button
            type='button'
            {...props(modalStyles.secondary)}
            onClick={() => {
              onShip(pickKind(choice), 'approve');
            }}
          >
            Ship and wait for approval
          </button>
          <button
            type='button'
            {...props(modalStyles.danger)}
            onClick={() => {
              onShip(pickKind(choice), 'watch');
            }}
          >
            Ship and watch agent
          </button>
        </div>
      </form>
    </dialog>
  );
}

const modalStyles = create({
  dialog: {
    backgroundColor: 'transparent',
    borderStyle: 'none',
    margin: 'auto',
    maxWidth: 'calc(100% - 2rem)',
    padding: 0,
    width: '480px',
    '::backdrop': {
      backgroundColor: 'rgba(17, 24, 39, 0.45)',
    },
  },
  panel: {
    backgroundColor: tokens.colorSurface,
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusData,
    borderStyle: 'solid',
    borderWidth: 1,
    boxShadow: tokens.shadowCard,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space12,
    padding: tokens.space24,
  },
  eyebrow: {
    color: tokens.colorFault,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    letterSpacing: '0.04em',
    margin: 0,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: tokens.fontSizeTitle,
    fontWeight: 600,
    letterSpacing: '-0.02em',
    lineHeight: tokens.lineHeightTitle,
    margin: 0,
  },
  body: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
  },
  choices: {
    borderStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space8,
    margin: 0,
    minWidth: 0,
    padding: 0,
  },
  legend: {
    color: tokens.colorSubtle,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    letterSpacing: '0.04em',
    marginBottom: tokens.space8,
    textTransform: 'uppercase',
  },
  choice: {
    alignItems: 'flex-start',
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusControl,
    borderStyle: 'solid',
    borderWidth: 1,
    cursor: 'pointer',
    display: 'flex',
    gap: tokens.space12,
    padding: tokens.space12,
    ':has(input:checked)': {
      backgroundColor: tokens.colorFaultSoft,
      borderColor: tokens.colorFault,
    },
  },
  radio: {
    accentColor: tokens.colorFault,
    marginTop: '3px',
  },
  choiceCopy: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space4,
    minWidth: 0,
  },
  choiceTitle: {
    color: tokens.colorInk,
    fontSize: tokens.fontSizeLabel,
    fontWeight: 600,
  },
  choiceDetail: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeMeta,
    lineHeight: tokens.lineHeightBody,
  },
  seen: {
    color: tokens.colorHealthy,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.space8,
    justifyContent: 'flex-end',
    marginTop: tokens.space8,
  },
  secondary: {
    backgroundColor: tokens.colorSurface,
    borderColor: tokens.colorLineStrong,
    borderRadius: tokens.radiusControl,
    borderStyle: 'solid',
    borderWidth: 1,
    color: tokens.colorInk,
    cursor: 'pointer',
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeLabel,
    fontWeight: 500,
    paddingBlock: tokens.space12,
    paddingInline: tokens.space16,
  },
  danger: {
    backgroundColor: tokens.colorFault,
    borderRadius: tokens.radiusControl,
    borderStyle: 'none',
    color: tokens.colorSurface,
    cursor: 'pointer',
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeLabel,
    fontWeight: 500,
    paddingBlock: tokens.space12,
    paddingInline: tokens.space16,
  },
});

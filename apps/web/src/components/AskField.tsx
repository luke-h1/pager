'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { create, keyframes, props } from '@stylexjs/stylex';
import {
  askClientError,
  askTextMaxLength,
  rollbackThought,
  type AskResult,
  type Incident,
} from '@pager/common';
import { roomStyles } from '@src/components/room.styles.ts';
import { tokens } from '../styles/tokens.stylex.ts';

const askHeading = 'Ask Llama 3.1';

interface RecoveryNotice {
  id: string;
  text: string;
}

interface AskFieldProps {
  awaitApproval: boolean;
  disabled: boolean;
  fill?: boolean;
  incident: Incident | null;
  incidentAsk: number;
  incidentId: string | null;
  incidentOpen: boolean;
  onAsk: (text: string) => Promise<AskResult>;
  onAwaitApprovalDone: () => void;
  onRollback: () => Promise<boolean>;
  onWatchAgentFixDone: () => void;
  recoveryNotice: RecoveryNotice | null;
  watchAgentFix: boolean;
}

type ChatRole = 'assistant' | 'user';

interface ChatMessage {
  approval?: boolean;
  at: number;
  id: string;
  role: ChatRole;
  suggestRollback: boolean;
  text: string;
}

const agentFixQuestion =
  "What's wrong with this incident, and should we roll back the release?";

const incidentQuestion = "What's wrong with this incident?";

const quietPrompts = [
  'How many incidents have occurred?',
  'Why might errors spike?',
  'What does this room watch?',
  'When should we roll back?',
] as const;

const thinkSteps = [
  'Reading the live error rate',
  'Checking past incidents',
  'Deciding whether a roll back would help',
] as const;

const rollbackSteps = [
  'Checking whether the incident is actually over',
  'Matching this fault to a previous fix',
] as const;

function PagerMark({ live }: { live: boolean }) {
  return (
    <span
      {...props(askStyles.mark, live ? askStyles.markLive : null)}
      aria-hidden='true'
    >
      <svg width='28' height='28' viewBox='0 0 28 28'>
        <rect x='1.5' y='4' width='25' height='20' rx='5' fill='currentColor' />
        <rect x='4.5' y='7' width='19' height='10' rx='2' fill='#f3f4f6' />
        <circle cx='14' cy='20.5' r='1.7' fill={live ? '#10b981' : '#d1d5db'} />
      </svg>
    </span>
  );
}

const incidentPrompts = [
  'What failed?',
  'Should we roll back?',
  'What release is live?',
] as const;

function postedMessage(
  role: ChatRole,
  text: string,
  suggestRollback = false,
  approval = false,
): ChatMessage {
  const message: ChatMessage = {
    at: Date.now(),
    id: crypto.randomUUID(),
    role,
    suggestRollback,
    text,
  };
  if (approval) {
    message.approval = true;
  }

  return message;
}

function rollbackActionLabel(rolling: boolean, approval: boolean): string {
  if (rolling) {
    return approval ? 'Approving…' : 'Rolling back…';
  }

  return approval ? 'Approve roll back' : 'Roll back release';
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    window.setTimeout(resolve, ms);
  });
}

export function AskField({
  awaitApproval,
  disabled,
  fill = false,
  incident,
  incidentAsk,
  incidentId,
  incidentOpen,
  onAsk,
  onAwaitApprovalDone,
  onRollback,
  onWatchAgentFixDone,
  recoveryNotice,
  watchAgentFix,
}: AskFieldProps) {
  const listId = useId();
  const inputId = useId();
  const titleId = useId();
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [thinkIndex, setThinkIndex] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const promptedIncidentRef = useRef<string | null>(null);
  const agentRunRef = useRef<string | null>(null);
  const recoveryPostedRef = useRef<string | null>(null);
  const askInFlightRef = useRef(false);
  const incidentRef = useRef(incident);
  const askRef = useRef(onAsk);
  const rollbackRef = useRef(onRollback);
  const watchDoneRef = useRef(onWatchAgentFixDone);
  const busy = disabled || pending || rollingBack;
  const canSend = !busy && text.trim() !== '';

  useEffect(() => {
    incidentRef.current = incident;
    askRef.current = onAsk;
    rollbackRef.current = onRollback;
    watchDoneRef.current = onWatchAgentFixDone;
  }, [incident, onAsk, onRollback, onWatchAgentFixDone]);

  useEffect(() => {
    if (!pending && !rollingBack) {
      return undefined;
    }

    const steps = rollingBack ? rollbackSteps : thinkSteps;
    const timer = window.setInterval(() => {
      setThinkIndex(index => (index + 1) % steps.length);
    }, 1400);
    return () => {
      window.clearInterval(timer);
    };
  }, [pending, rollingBack]);

  useEffect(() => {
    const node = scrollerRef.current;
    if (node === null) {
      return;
    }

    node.scrollTop = node.scrollHeight;
  }, [messages, pending, rollingBack]);

  useEffect(() => {
    if (recoveryNotice === null) {
      return;
    }

    if (recoveryPostedRef.current === recoveryNotice.id) {
      return;
    }

    recoveryPostedRef.current = recoveryNotice.id;
    setMessages(current => [
      ...current,
      postedMessage('assistant', recoveryNotice.text),
    ]);
  }, [recoveryNotice]);

  useEffect(() => {
    if (!incidentOpen || incidentId === null || disabled) {
      if (watchAgentFix && disabled) {
        watchDoneRef.current();
      }

      return undefined;
    }

    let aborted = false;
    const agentRun = watchAgentFix || awaitApproval;

    if (agentRun && agentRunRef.current !== incidentId) {
      const approve = awaitApproval && !watchAgentFix;
      agentRunRef.current = incidentId;
      promptedIncidentRef.current = incidentId;
      void (async () => {
        document
          .getElementById('ask-panel')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (aborted) {
          return;
        }

        setMessages(current => [
          ...current,
          postedMessage(
            'assistant',
            approve
              ? 'Incident open. Checking the bad deploy. I will wait for your approval before rolling back.'
              : 'Incident open. Checking the bad deploy…',
          ),
          postedMessage('user', agentFixQuestion),
        ]);
        setPending(true);
        try {
          const result = await askRef.current(agentFixQuestion);
          if (aborted || agentRunRef.current !== incidentId) {
            return;
          }

          if (approve) {
            setMessages(current => [
              ...current,
              postedMessage('assistant', result.answer, true, true),
            ]);
            return;
          }

          setMessages(current => [
            ...current,
            postedMessage('assistant', result.answer),
          ]);
          setPending(false);
          await wait(1100);
          if (aborted || agentRunRef.current !== incidentId) {
            return;
          }

          setRollingBack(true);
          const thought = rollbackThought(incidentRef.current);
          const applied = await rollbackRef.current();
          if (agentRunRef.current !== incidentId) {
            return;
          }

          setMessages(current => [
            ...current,
            postedMessage(
              'assistant',
              applied
                ? thought
                : 'Roll back did not apply. Use Manual roll back if the bad release is still live.',
            ),
          ]);
        } catch {
          if (aborted) {
            return;
          }

          setMessages(current => [
            ...current,
            postedMessage(
              'assistant',
              'Agent fix failed. Use Manual roll back if needed.',
            ),
          ]);
        } finally {
          if (agentRunRef.current === incidentId) {
            setPending(false);
            if (!approve) {
              setRollingBack(false);
              watchDoneRef.current();
            }
          }
        }
      })();
    } else if (
      !watchAgentFix &&
      !awaitApproval &&
      promptedIncidentRef.current !== incidentId
    ) {
      promptedIncidentRef.current = incidentId;
      setMessages(current => [
        ...current,
        postedMessage(
          'assistant',
          'Incident open. Ask what failed, or whether we should roll back.',
        ),
      ]);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    }

    return () => {
      aborted = true;
    };
  }, [awaitApproval, disabled, incidentId, incidentOpen, watchAgentFix]);

  const sendAsk = useCallback(
    async (next: string) => {
      if (next === '' || busy || askInFlightRef.current) {
        return;
      }

      if (next.length > askTextMaxLength) {
        setMessages(current => [
          ...current,
          postedMessage('user', next),
          postedMessage('assistant', askClientError('invalid ask')),
        ]);
        setText('');
        return;
      }

      askInFlightRef.current = true;
      setMessages(current => [...current, postedMessage('user', next)]);
      setText('');
      setPending(true);

      try {
        const result = await onAsk(next);
        setMessages(current => [
          ...current,
          postedMessage('assistant', result.answer, result.suggestRollback),
        ]);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        setMessages(current => [
          ...current,
          postedMessage('assistant', askClientError(message)),
        ]);
      } finally {
        askInFlightRef.current = false;
        setPending(false);
      }
    },
    [busy, onAsk],
  );

  const waitingForApproval = messages.some(
    message => message.approval === true && message.suggestRollback,
  );
  const seenIncidentAsk = useRef(0);
  useEffect(() => {
    if (incidentAsk === 0 || incidentAsk === seenIncidentAsk.current) {
      return;
    }

    seenIncidentAsk.current = incidentAsk;
    void sendAsk(incidentQuestion);
  }, [incidentAsk, sendAsk]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    void sendAsk(text.trim());
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }

    event.preventDefault();
    void submit();
  };

  return (
    <section
      {...props(askStyles.shell, fill ? askStyles.shellFill : null)}
      id='ask-panel'
      aria-labelledby={titleId}
    >
      <div
        {...props(roomStyles.sectionHeader, fill ? askStyles.railHeader : null)}
      >
        <h2 id={titleId} {...props(askStyles.titleRow)}>
          <PagerMark live={pending || rollingBack} />
          {askHeading}
        </h2>
        <span {...props(roomStyles.sectionHint)}>
          {rollingBack
            ? 'Rolling back'
            : pending
              ? 'Thinking'
              : waitingForApproval
                ? 'Waiting for approval'
                : watchAgentFix
                  ? 'Watching agent'
                  : 'Workers AI'}
        </span>
      </div>

      <div
        {...props(
          askStyles.panel,
          fill ? askStyles.panelFill : null,
          fill ? askStyles.panelRail : null,
        )}
      >
        <div
          {...props(askStyles.thread, fill ? askStyles.threadFill : null)}
          ref={scrollerRef}
          id={listId}
          role='log'
          aria-live='polite'
          aria-relevant='additions'
        >
          {messages.length === 0 && !pending ? (
            <div {...props(askStyles.empty)}>
              <h3 {...props(askStyles.emptyTitle)}>
                {incidentOpen ? 'Incident open' : askHeading}
              </h3>
              <p {...props(askStyles.emptyCopy)}>
                {incidentOpen
                  ? 'What failed, and should we roll back?'
                  : 'Ask about errors, the open incident, or a roll back.'}
              </p>
              <ul {...props(askStyles.suggestions, askStyles.suggestionsEmpty)}>
                {(incidentOpen ? incidentPrompts : quietPrompts).map(prompt => (
                  <li key={prompt} {...props(askStyles.promptItem)}>
                    <button
                      type='button'
                      disabled={busy}
                      {...props(
                        askStyles.promptChip,
                        busy ? askStyles.controlDisabled : null,
                      )}
                      onClick={() => {
                        void sendAsk(prompt);
                      }}
                    >
                      {prompt}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div {...props(askStyles.messages)}>
              {messages.map(message => (
                <article
                  key={message.id}
                  {...props(
                    askStyles.row,
                    message.role === 'user' ? askStyles.rowUser : null,
                  )}
                >
                  {message.role === 'assistant' ? (
                    <PagerMark live={false} />
                  ) : null}
                  <div
                    {...props(
                      askStyles.bubble,
                      message.role === 'user'
                        ? askStyles.bubbleUser
                        : askStyles.bubbleAssistant,
                    )}
                  >
                    <div {...props(askStyles.messageMeta)}>
                      <span {...props(askStyles.roleLabel)}>
                        {message.role === 'user' ? 'You' : 'Pager'}
                      </span>
                      <time
                        dateTime={new Date(message.at).toISOString()}
                        {...props(askStyles.messageTime)}
                      >
                        {new Date(message.at).toLocaleTimeString()}
                      </time>
                    </div>
                    <p {...props(askStyles.bubbleText)}>{message.text}</p>
                    {message.suggestRollback ? (
                      <button
                        type='button'
                        disabled={busy}
                        {...props(
                          askStyles.rollbackButton,
                          busy ? askStyles.controlDisabled : null,
                        )}
                        onClick={() => {
                          setRollingBack(true);
                          void onRollback()
                            .then(applied => {
                              if (!applied) {
                                return;
                              }

                              setMessages(current =>
                                current.map(item =>
                                  item.id === message.id
                                    ? {
                                        ...item,
                                        approval: false,
                                        suggestRollback: false,
                                      }
                                    : item,
                                ),
                              );
                              if (message.approval === true) {
                                onAwaitApprovalDone();
                              }
                            })
                            .finally(() => {
                              setRollingBack(false);
                            });
                        }}
                      >
                        {rollbackActionLabel(
                          rollingBack,
                          message.approval === true,
                        )}
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
              {pending || rollingBack ? (
                <article {...props(askStyles.row)}>
                  <PagerMark live />
                  <div {...props(askStyles.bubble, askStyles.bubbleAssistant)}>
                    <span {...props(askStyles.roleLabel)}>Pager</span>
                    <p {...props(askStyles.thoughtStep)}>
                      {
                        (rollingBack ? rollbackSteps : thinkSteps)[
                          thinkIndex %
                            (rollingBack ? rollbackSteps : thinkSteps).length
                        ]
                      }
                    </p>
                    <p {...props(askStyles.thinking)}>Thinking</p>
                  </div>
                </article>
              ) : null}
            </div>
          )}
        </div>

        {messages.length > 0 ? (
          <ul {...props(askStyles.suggestions)}>
            {(incidentOpen ? incidentPrompts : quietPrompts).map(prompt => (
              <li key={prompt} {...props(askStyles.promptItem)}>
                <button
                  type='button'
                  disabled={busy}
                  {...props(
                    askStyles.promptChip,
                    busy ? askStyles.controlDisabled : null,
                  )}
                  onClick={() => {
                    void sendAsk(prompt);
                  }}
                >
                  {prompt}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <form
          {...props(askStyles.composer)}
          onSubmit={event => void submit(event)}
        >
          <label {...props(roomStyles.visuallyHidden)} htmlFor={inputId}>
            Ask the room
          </label>
          <div {...props(askStyles.composerShell)}>
            <textarea
              {...props(askStyles.input)}
              id={inputId}
              ref={inputRef}
              value={text}
              disabled={busy}
              rows={1}
              maxLength={askTextMaxLength}
              name='ask'
              placeholder={
                disabled
                  ? 'Connect to the room to ask'
                  : incidentOpen
                    ? 'Ask about this incident…'
                    : 'Ask about rates, incidents, or roll back…'
              }
              aria-controls={listId}
              onChange={event => {
                setText(event.target.value);
              }}
              onKeyDown={onComposerKeyDown}
            />
            <button
              type='submit'
              disabled={!canSend}
              aria-label='Send'
              {...props(
                askStyles.send,
                !canSend ? askStyles.controlDisabled : null,
              )}
            >
              <span aria-hidden='true'>↑</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

const ledPulse = keyframes({
  '0%': { opacity: 1 },
  '50%': { opacity: 0.4 },
  '100%': { opacity: 1 },
});

const askStyles = create({
  shell: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space12,
  },
  shellFill: {
    display: 'flex',
    flex: '1',
    flexDirection: 'column',
    gap: 0,
    height: '100%',
    minHeight: 0,
  },
  railHeader: {
    borderBottomColor: tokens.colorLine,
    borderBottomStyle: 'solid',
    borderBottomWidth: 1,
    flexShrink: 0,
    paddingBlock: tokens.space12,
    paddingInline: tokens.space16,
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
    minHeight: '360px',
    overflow: 'hidden',
  },
  panelFill: {
    flex: '1',
    minHeight: 0,
  },
  panelRail: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    borderStyle: 'none',
    borderWidth: 0,
    boxShadow: 'none',
    minHeight: 0,
  },
  thread: {
    flex: '1',
    minHeight: '260px',
    overflowY: 'auto',
    paddingBlock: tokens.space16,
    paddingInline: tokens.space16,
  },
  threadFill: {
    minHeight: 0,
  },
  empty: {
    alignItems: 'flex-start',
    display: 'flex',
    flex: '1',
    flexDirection: 'column',
    gap: tokens.space12,
    justifyContent: 'center',
    minHeight: '240px',
    paddingInline: tokens.space4,
  },
  emptyTitle: {
    color: tokens.colorInk,
    fontSize: tokens.fontSizeTitle,
    fontWeight: 600,
    letterSpacing: '-0.02em',
    margin: 0,
  },
  emptyCopy: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeLabel,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
    maxWidth: '34ch',
  },
  suggestions: {
    display: 'flex',
    flexShrink: 0,
    flexWrap: 'wrap',
    gap: tokens.space8,
    listStyle: 'none',
    margin: 0,
    paddingInline: tokens.space16,
    paddingTop: tokens.space12,
  },
  suggestionsEmpty: {
    marginTop: tokens.space4,
    paddingInline: 0,
    paddingTop: 0,
    width: '100%',
  },
  promptItem: {
    display: 'inline-flex',
    margin: 0,
    padding: 0,
  },
  promptChip: {
    backgroundColor: tokens.colorPaper,
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusPill,
    borderStyle: 'solid',
    borderWidth: 1,
    color: tokens.colorInk,
    cursor: 'pointer',
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeMeta,
    paddingBlock: tokens.space8,
    paddingInline: tokens.space12,
    textAlign: 'left',
    transitionDuration: tokens.durationFast,
    transitionProperty: 'background-color, border-color',
    transitionTimingFunction: tokens.easeOut,
    ':hover': {
      backgroundColor: tokens.colorSurface,
      borderColor: tokens.colorLineStrong,
    },
  },
  messages: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space16,
  },
  titleRow: {
    alignItems: 'center',
    display: 'flex',
    fontSize: tokens.fontSizeTitle,
    fontWeight: 600,
    gap: tokens.space8,
    letterSpacing: '-0.02em',
    lineHeight: tokens.lineHeightTitle,
    margin: 0,
  },
  mark: {
    color: tokens.colorInk,
    display: 'inline-flex',
    flex: '0 0 auto',
    marginTop: '2px',
  },
  markLive: {
    animationDuration: '1.4s',
    animationIterationCount: 'infinite',
    animationName: ledPulse,
    animationTimingFunction: 'ease-in-out',
    '@media (prefers-reduced-motion: reduce)': {
      animationName: 'none',
    },
  },
  row: {
    alignItems: 'flex-start',
    display: 'flex',
    gap: tokens.space8,
    justifyContent: 'flex-start',
  },
  rowUser: {
    justifyContent: 'flex-end',
  },
  bubble: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space8,
    maxWidth: '92%',
  },
  bubbleUser: {
    backgroundColor: tokens.colorPaper,
    borderRadius: '12px 12px 4px 12px',
    color: tokens.colorInk,
    paddingBlock: tokens.space12,
    paddingInline: tokens.space12,
  },
  bubbleAssistant: {
    color: tokens.colorInk,
    paddingBlock: 0,
    paddingInline: 0,
  },
  messageMeta: {
    alignItems: 'baseline',
    display: 'flex',
    gap: tokens.space8,
    justifyContent: 'space-between',
  },
  roleLabel: {
    fontFamily: tokens.fontMono,
    fontSize: '11px',
    fontWeight: 500,
    letterSpacing: '0.04em',
    opacity: 0.55,
    textTransform: 'uppercase',
  },
  messageTime: {
    color: tokens.colorSubtle,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    fontVariantNumeric: 'tabular-nums',
  },
  bubbleText: {
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
    whiteSpace: 'pre-wrap',
  },
  thoughtStep: {
    color: tokens.colorInk,
    fontSize: tokens.fontSizeLabel,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
  },
  thinking: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeBody,
    fontStyle: 'italic',
    lineHeight: tokens.lineHeightBody,
    margin: 0,
  },
  rollbackButton: {
    alignSelf: 'flex-start',
    backgroundColor: tokens.colorHealthySoft,
    borderColor: tokens.colorHealthy,
    borderRadius: tokens.radiusControl,
    borderStyle: 'solid',
    borderWidth: 1,
    color: tokens.colorHealthy,
    cursor: 'pointer',
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeLabel,
    fontWeight: 500,
    marginTop: tokens.space4,
    paddingBlock: tokens.space8,
    paddingInline: tokens.space12,
    transitionDuration: tokens.durationFast,
    transitionProperty: 'transform, opacity',
    transitionTimingFunction: tokens.easeOut,
    ':active': {
      transform: 'scale(0.97)',
    },
    '@media (prefers-reduced-motion: reduce)': {
      transitionDuration: '0ms',
      ':active': {
        transform: 'none',
      },
    },
  },
  composer: {
    backgroundColor: tokens.colorSurface,
    borderTopColor: tokens.colorLine,
    borderTopStyle: 'solid',
    borderTopWidth: 1,
    flexShrink: 0,
    paddingBlock: tokens.space12,
    paddingInline: tokens.space16,
  },
  composerShell: {
    alignItems: 'flex-end',
    backgroundColor: tokens.colorPaper,
    borderColor: tokens.colorLine,
    borderRadius: '14px',
    borderStyle: 'solid',
    borderWidth: 1,
    display: 'flex',
    gap: tokens.space8,
    paddingBlock: tokens.space8,
    paddingInline: tokens.space8,
    paddingLeft: tokens.space12,
  },
  input: {
    backgroundColor: 'transparent',
    borderStyle: 'none',
    borderWidth: 0,
    color: tokens.colorInk,
    flex: '1',
    fontFamily: tokens.fontSans,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    maxHeight: '120px',
    minHeight: '36px',
    minWidth: 0,
    paddingBlock: tokens.space8,
    paddingInline: 0,
    resize: 'none',
    ':disabled': {
      color: tokens.colorMuted,
    },
    ':focus': {
      outlineStyle: 'none',
    },
    ':focus-visible': {
      outlineColor: tokens.colorInk,
      outlineOffset: '2px',
      outlineStyle: 'solid',
      outlineWidth: '2px',
    },
  },
  send: {
    alignItems: 'center',
    backgroundColor: tokens.colorInk,
    borderRadius: tokens.radiusPill,
    borderStyle: 'none',
    color: tokens.colorSurface,
    cursor: 'pointer',
    display: 'inline-flex',
    flexShrink: 0,
    fontFamily: tokens.fontSans,
    fontSize: '16px',
    fontWeight: 600,
    height: '36px',
    justifyContent: 'center',
    lineHeight: 1,
    transitionDuration: tokens.durationFast,
    transitionProperty: 'transform, opacity',
    transitionTimingFunction: tokens.easeOut,
    width: '36px',
    ':active': {
      transform: 'scale(0.97)',
    },
    '@media (prefers-reduced-motion: reduce)': {
      transitionDuration: '0ms',
      ':active': {
        transform: 'none',
      },
    },
  },
  controlDisabled: {
    cursor: 'not-allowed',
    opacity: 0.45,
    ':active': {
      transform: 'none',
    },
  },
});

import { create, props } from '@stylexjs/stylex';
import type { TimelineEntry } from '@pager/common';
import { tokens } from '../styles/tokens.stylex.ts';

interface TimelineProps {
  entries: readonly TimelineEntry[];
}

export function Timeline({ entries }: TimelineProps) {
  if (entries.length === 0) {
    return (
      <p {...props(timelineStyles.empty)}>
        Quiet so far. Shop traffic is flowing.
      </p>
    );
  }

  const ordered = [...entries].reverse();

  return (
    <ol {...props(timelineStyles.timelineList)}>
      {ordered.map((entry, index) => (
        <li key={entry.id} {...props(timelineStyles.timelineItem)}>
          <span
            {...props(
              timelineStyles.marker,
              index === 0 ? timelineStyles.markerLive : null,
            )}
            aria-hidden='true'
          />
          <div {...props(timelineStyles.body)}>
            <div {...props(timelineStyles.meta)}>
              <span {...props(timelineStyles.author)}>{entry.author}</span>
              <span {...props(timelineStyles.timelineTime)}>
                {new Date(entry.at).toLocaleTimeString()}
              </span>
            </div>
            <p {...props(timelineStyles.timelineText)}>{entry.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const timelineStyles = create({
  timelineList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
    listStyle: 'none',
    margin: 0,
    paddingBlock: tokens.space4,
    paddingInline: tokens.space4,
  },
  timelineItem: {
    display: 'grid',
    gap: tokens.space12,
    gridTemplateColumns: '16px 1fr',
    paddingBlock: tokens.space12,
    position: 'relative',
    '::before': {
      backgroundColor: tokens.colorLine,
      bottom: 0,
      content: '""',
      left: '7.5px',
      position: 'absolute',
      top: 0,
      width: '1px',
    },
    ':first-child::before': {
      top: `calc(${tokens.space12} + ${tokens.space4} + 5px)`,
    },
    ':last-child::before': {
      bottom: 'auto',
      height: `calc(${tokens.space12} + ${tokens.space4} + 5px)`,
    },
    ':only-child::before': {
      display: 'none',
    },
  },
  marker: {
    backgroundColor: tokens.colorLineStrong,
    borderRadius: tokens.radiusPill,
    height: '10px',
    justifySelf: 'center',
    marginTop: tokens.space4,
    position: 'relative',
    width: '10px',
    zIndex: 1,
  },
  markerLive: {
    backgroundColor: tokens.colorLive,
    boxShadow: `0 0 0 3px ${tokens.colorHealthySoft}`,
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space4,
    minWidth: 0,
  },
  meta: {
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.space8,
    justifyContent: 'space-between',
  },
  author: {
    color: tokens.colorInk,
    fontSize: tokens.fontSizeLabel,
    fontWeight: 600,
  },
  timelineTime: {
    color: tokens.colorSubtle,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
  },
  timelineText: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
    maxWidth: '68ch',
  },
  empty: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
  },
});

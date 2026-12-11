'use client';

import { create, props } from '@stylexjs/stylex';
import type { PastIncident } from '@pager/common';
import { roomStyles } from '@src/components/room.styles.ts';
import { tokens } from '../styles/tokens.stylex.ts';

interface PostmortemProps {
  incident: PastIncident;
}

export function Postmortem({ incident }: PostmortemProps) {
  const body = incident.postmortem?.trim() ?? '';
  if (body === '') {
    return null;
  }

  return (
    <section
      {...props(postmortemStyles.shell, roomStyles.surface)}
      aria-label='Postmortem'
    >
      <div {...props(roomStyles.sectionHeader)}>
        <h2 {...props(roomStyles.sectionTitle)}>Postmortem</h2>
        <span {...props(roomStyles.sectionHint)}>
          {new Date(incident.startedAt).toLocaleString()}
        </span>
      </div>
      <p {...props(postmortemStyles.body)}>{body}</p>
    </section>
  );
}

const postmortemStyles = create({
  shell: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space12,
    paddingBlock: tokens.space16,
    paddingInline: tokens.space16,
  },
  body: {
    color: tokens.colorInk,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
    whiteSpace: 'pre-wrap',
  },
});

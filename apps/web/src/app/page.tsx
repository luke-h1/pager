import type { Metadata } from 'next';
import Link from 'next/link';
import { create, props } from '@stylexjs/stylex';
import { TechStack } from '../components/TechStack.tsx';
import { tokens } from '../styles/tokens.stylex.ts';

export const metadata: Metadata = {
  title: {
    absolute: 'Pager',
  },
};

export default function HomePage() {
  return (
    <main {...props(styles.page)}>
      <p {...props(styles.eyebrow)}>Pager</p>
      <h1 {...props(styles.title)}>
        An AI powered way to roll back bad deploys
      </h1>
      <p {...props(styles.body)}>
        Observe a mock e-commerce store&apos;s traffic and break production! Let
        the agent roll it back automatically or use the Ask + Manual buttons to
        roll it back yourself and get a post mortem via the agent
      </p>
      <Link href='/room/demo' {...props(styles.link)} prefetch>
        Enter demo room
      </Link>
      <TechStack />
    </main>
  );
}

const styles = create({
  page: {
    backgroundColor: tokens.colorPaper,
    color: tokens.colorInk,
    display: 'flex',
    flexDirection: 'column',
    fontFamily: tokens.fontSans,
    gap: tokens.space16,
    marginInline: 'auto',
    maxWidth: '640px',
    minHeight: '100dvh',
    padding: tokens.space32,
  },
  eyebrow: {
    color: tokens.colorMuted,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    letterSpacing: '0.06em',
    margin: 0,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: tokens.fontSizeDisplay,
    fontWeight: 600,
    letterSpacing: '-0.03em',
    lineHeight: tokens.lineHeightTitle,
    margin: 0,
    textWrap: 'balance',
  },
  body: {
    color: tokens.colorMuted,
    fontSize: tokens.fontSizeBody,
    lineHeight: tokens.lineHeightBody,
    margin: 0,
    maxWidth: '42ch',
  },
  link: {
    alignItems: 'center',
    backgroundColor: tokens.colorInk,
    borderRadius: tokens.radiusControl,
    color: tokens.colorSurface,
    display: 'inline-flex',
    fontSize: tokens.fontSizeLabel,
    fontWeight: 500,
    marginTop: tokens.space8,
    paddingBlock: tokens.space12,
    paddingInline: tokens.space16,
    textDecoration: 'none',
    width: 'fit-content',
  },
});

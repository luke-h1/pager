'use client';

import { create, props } from '@stylexjs/stylex';
import { tokens } from '../styles/tokens.stylex.ts';

interface ActionButtonsProps {
  disabled: boolean;
  onRollback: () => void;
  onShipFault: () => void;
  phone?: boolean;
}

export function ActionButtons({
  disabled,
  onRollback,
  onShipFault,
  phone,
}: ActionButtonsProps) {
  return (
    <div
      {...props(
        phone === true
          ? actionButtonStyles.phoneBar
          : actionButtonStyles.desktopActions,
      )}
      role='toolbar'
      aria-label='Room actions'
    >
      <button
        type='button'
        disabled={disabled}
        {...props(
          actionButtonStyles.button,
          disabled ? actionButtonStyles.buttonDisabled : null,
        )}
        onClick={onShipFault}
      >
        Ship a fault
      </button>
      <button
        type='button'
        disabled={disabled}
        {...props(
          actionButtonStyles.buttonSecondary,
          disabled ? actionButtonStyles.buttonDisabled : null,
        )}
        onClick={() => {
          void onRollback();
        }}
      >
        Manual roll back
      </button>
    </div>
  );
}

const actionButtonStyles = create({
  desktopActions: {
    alignItems: 'center',
    display: 'none',
    flexWrap: 'wrap',
    gap: tokens.space8,
    justifyContent: 'flex-end',
    position: 'relative',
    '@media (min-width: 768px)': {
      display: 'flex',
    },
  },
  phoneBar: {
    alignItems: 'center',
    backgroundColor: tokens.colorSurface,
    borderTopColor: tokens.colorLine,
    borderTopStyle: 'solid',
    borderTopWidth: 1,
    bottom: 0,
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.space8,
    left: 0,
    paddingBottom: `max(${tokens.space12}, env(safe-area-inset-bottom))`,
    paddingInline: tokens.space16,
    paddingTop: tokens.space12,
    position: 'fixed',
    right: 0,
    zIndex: 20,
    '@media (min-width: 768px)': {
      display: 'none',
    },
  },
  button: {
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
  buttonSecondary: {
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
    transitionDuration: tokens.durationFast,
    transitionProperty: 'transform, opacity, background-color',
    transitionTimingFunction: tokens.easeOut,
    ':hover': {
      backgroundColor: tokens.colorPaper,
    },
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
  buttonDisabled: {
    cursor: 'not-allowed',
    opacity: 0.45,
    ':active': {
      transform: 'none',
    },
    ':hover': {
      backgroundColor: tokens.colorSurface,
    },
  },
});

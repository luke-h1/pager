import { create, keyframes, props } from '@stylexjs/stylex';
import type { MetricsBucket } from '@pager/common';
import { chartPoints, releaseMarkAts } from '@src/util/metricsWindow.ts';
import { tokens } from '../styles/tokens.stylex.ts';

interface MetricsChartProps {
  buckets: readonly MetricsBucket[];
}

type RateKind = 'error' | 'success';

const width = 640;
const height = 112;
const padX = 12;
const padY = 12;
const line = '#e5e7eb';
const muted = '#9ca3af';

const palette = {
  error: {
    stroke: '#dc2626',
    fill: 'rgba(220, 38, 38, 0.14)',
  },
  success: {
    stroke: '#059669',
    fill: 'rgba(5, 150, 105, 0.14)',
  },
} as const;

function rateFor(
  kind: RateKind,
  point: { errorRate: number; successRate: number },
): number {
  return kind === 'error' ? point.errorRate : point.successRate;
}

function RatePanel({
  buckets,
  kind,
}: {
  buckets: readonly MetricsBucket[];
  kind: RateKind;
}) {
  const points = chartPoints(buckets);
  const marks = releaseMarkAts(points);
  const values = points.map(point => rateFor(kind, point));
  const maxRate = Math.max(0.05, ...values);
  const minAt = points[0]?.at ?? 0;
  const maxAt = points.at(-1)?.at ?? minAt + 1;
  const span = Math.max(1, maxAt - minAt);
  const latest = values.at(-1) ?? 0;
  const rateLabel = `${Math.round(latest * 100)}%`;
  const waiting = points.length === 0;
  const title = kind === 'error' ? 'Error rate' : 'Success rate';
  const colors = palette[kind];

  const coords = points.map(point => {
    const x = padX + ((point.at - minAt) / span) * (width - padX * 2);
    const y =
      height - padY - (rateFor(kind, point) / maxRate) * (height - padY * 2);
    return { x, y };
  });

  const linePath =
    coords.length === 0
      ? ''
      : coords
          .map(
            (point, index) =>
              `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
          )
          .join(' ');

  const areaPath =
    coords.length === 0
      ? ''
      : `${linePath} L${coords.at(-1)!.x.toFixed(1)} ${(height - padY).toFixed(1)} L${coords[0]!.x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

  const baselineY = height - padY;
  const head = coords.at(-1);

  return (
    <div {...props(metricsChartStyles.surface)}>
      <div {...props(metricsChartStyles.header)}>
        <div {...props(metricsChartStyles.metricBlock)}>
          <h3 {...props(metricsChartStyles.metricLabel)}>{title}</h3>
          <p
            {...props(
              metricsChartStyles.metricValue,
              kind === 'success' ? metricsChartStyles.metricHealthy : null,
            )}
          >
            {waiting ? '—' : rateLabel}
          </p>
        </div>
        <span {...props(metricsChartStyles.rateLabel)}>
          <span {...props(metricsChartStyles.liveDot)} aria-hidden='true' />
          Live
        </span>
      </div>
      <svg
        {...props(metricsChartStyles.chartSvg)}
        viewBox={`0 0 ${width} ${height}`}
        role='img'
        aria-label={
          waiting
            ? `${title} chart live, no samples yet`
            : `${title} ${rateLabel}`
        }
      >
        <line
          x1={padX}
          x2={width - padX}
          y1={baselineY}
          y2={baselineY}
          stroke={line}
          strokeWidth={1}
        />
        <line
          x1={padX}
          x2={width - padX}
          y1={padY}
          y2={padY}
          stroke={line}
          strokeWidth={1}
          strokeDasharray='2 6'
        />
        {marks.map(at => {
          const x = padX + ((at - minAt) / span) * (width - padX * 2);
          return (
            <line
              key={at}
              x1={x}
              x2={x}
              y1={padY}
              y2={height - padY}
              stroke={muted}
              strokeDasharray='4 4'
              strokeWidth={1}
            />
          );
        })}
        {areaPath !== '' ? (
          <path d={areaPath} fill={colors.fill} stroke='none' />
        ) : null}
        {linePath !== '' ? (
          <path
            d={linePath}
            fill='none'
            stroke={colors.stroke}
            strokeWidth={2.25}
          />
        ) : null}
        {head !== undefined ? (
          <>
            <circle
              {...props(metricsChartStyles.livePoint)}
              cx={head.x}
              cy={head.y}
              r={10}
              fill={colors.fill}
            />
            <circle
              {...props(metricsChartStyles.livePoint)}
              cx={head.x}
              cy={head.y}
              r={4}
              fill={colors.stroke}
            />
          </>
        ) : null}
      </svg>
    </div>
  );
}

export function MetricsChart({ buckets }: MetricsChartProps) {
  return (
    <div {...props(metricsChartStyles.grid)}>
      <RatePanel buckets={buckets} kind='error' />
      <RatePanel buckets={buckets} kind='success' />
    </div>
  );
}

const livePulse = keyframes({
  '0%': { opacity: 1 },
  '45%': { opacity: 0.35 },
  '100%': { opacity: 1 },
});

const metricsChartStyles = create({
  grid: {
    display: 'grid',
    gap: tokens.space12,
    gridTemplateColumns: {
      default: '1fr',
      '@media (min-width: 720px)': '1fr 1fr',
    },
  },
  chartSvg: {
    display: 'block',
    height: '112px',
    width: '100%',
  },
  header: {
    alignItems: 'flex-end',
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: tokens.space12,
  },
  metricBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.space4,
  },
  metricLabel: {
    color: tokens.colorMuted,
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    fontWeight: 400,
    letterSpacing: '0.04em',
    margin: 0,
    textTransform: 'uppercase',
  },
  metricValue: {
    color: tokens.colorInk,
    fontFamily: tokens.fontMono,
    fontSize: '28px',
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 500,
    letterSpacing: '-0.04em',
    lineHeight: 1,
    margin: 0,
  },
  metricHealthy: {
    color: tokens.colorHealthy,
  },
  rateLabel: {
    alignItems: 'center',
    color: tokens.colorSubtle,
    display: 'inline-flex',
    fontFamily: tokens.fontMono,
    fontSize: tokens.fontSizeMeta,
    gap: tokens.space8,
  },
  liveDot: {
    backgroundColor: tokens.colorLive,
    borderRadius: tokens.radiusPill,
    height: '6px',
    width: '6px',
  },
  livePoint: {
    animationDuration: '1.6s',
    animationIterationCount: 'infinite',
    animationName: livePulse,
    animationTimingFunction: 'ease-in-out',
    '@media (prefers-reduced-motion: reduce)': {
      animationName: 'none',
    },
  },
  surface: {
    backgroundColor: tokens.colorSurface,
    borderColor: tokens.colorLine,
    borderRadius: tokens.radiusData,
    borderStyle: 'solid',
    borderWidth: 1,
    boxShadow: tokens.shadowCard,
    padding: tokens.space16,
  },
});

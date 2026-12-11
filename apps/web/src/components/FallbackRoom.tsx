import { props } from '@stylexjs/stylex';
import { MetricsChart } from '@src/components/MetricsChart.tsx';
import { roomStyles } from '@src/components/room.styles.ts';

interface FallbackRoomProps {
  roomId: string;
}

export function FallbackRoom({ roomId }: FallbackRoomProps) {
  return (
    <main {...props(roomStyles.page)}>
      <div {...props(roomStyles.brandRow)}>
        <span>Pager</span>
        <span aria-hidden='true'>/</span>
        <span>War room</span>
      </div>

      <header {...props(roomStyles.topBar)}>
        <div {...props(roomStyles.titleBlock)}>
          <h1 {...props(roomStyles.title)}>{roomId}</h1>
          <div {...props(roomStyles.metaRow)}>
            <span {...props(roomStyles.metaChip)}>—</span>
            <span {...props(roomStyles.metaChip)}>0 here</span>
            <span
              {...props(roomStyles.statusPill, roomStyles.statusWatching)}
              role='status'
            >
              <span {...props(roomStyles.statusDot)} aria-hidden='true' />
              Connecting
            </span>
          </div>
        </div>
      </header>

      <div {...props(roomStyles.bandSlot)} aria-hidden='true'>
        <div {...props(roomStyles.band, roomStyles.bandIdle)}>{'\u00a0'}</div>
      </div>

      <section {...props(roomStyles.section)}>
        <div {...props(roomStyles.sectionHeader)}>
          <h2 {...props(roomStyles.sectionTitle)}>Rates</h2>
          <span {...props(roomStyles.sectionHint)}>Live window</span>
        </div>
        <MetricsChart buckets={[]} />
      </section>

      <section {...props(roomStyles.section)}>
        <div {...props(roomStyles.sectionHeader)}>
          <h2 {...props(roomStyles.sectionTitle)}>Timeline</h2>
          <span {...props(roomStyles.sectionHint)}>Room events</span>
        </div>
        <div {...props(roomStyles.surface)}>
          <p {...props(roomStyles.empty)}>
            Quiet so far. Shop traffic is flowing.
          </p>
        </div>
      </section>
    </main>
  );
}

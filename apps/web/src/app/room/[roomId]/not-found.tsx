import Link from 'next/link';
import { props } from '@stylexjs/stylex';
import { roomStyles } from '@src/components/room.styles.ts';

export default function RoomNotFound() {
  return (
    <main {...props(roomStyles.page)}>
      <h1 {...props(roomStyles.title)}>Room not found</h1>
      <p {...props(roomStyles.empty)}>
        That room id is not valid. Use letters, numbers, underscore, or hyphen.
      </p>
      <Link href='/room/demo' {...props(roomStyles.empty)}>
        Enter demo room
      </Link>
    </main>
  );
}

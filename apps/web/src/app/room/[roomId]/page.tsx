import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveRoom } from '@src/components/LiveRoom.tsx';
import { parseRoomId } from '@src/validation/room.ts';

interface RoomPageProps {
  params: Promise<{ roomId: string }>;
}

export async function generateMetadata({
  params,
}: RoomPageProps): Promise<Metadata> {
  const { roomId } = await params;
  const parsed = parseRoomId(roomId);
  return { title: parsed ?? 'Room' };
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { roomId } = await params;
  const parsed = parseRoomId(roomId);
  if (parsed === null) {
    notFound();
  }

  return <LiveRoom roomId={parsed} />;
}

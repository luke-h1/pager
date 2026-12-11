import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { parseRoomId } from '@src/validation/room.ts';

interface RoomLayoutProps {
  children: ReactNode;
  params: Promise<{ roomId: string }>;
}

export default async function RoomLayout({
  children,
  params,
}: RoomLayoutProps) {
  const { roomId } = await params;
  if (parseRoomId(roomId) === null) {
    notFound();
  }

  return children;
}

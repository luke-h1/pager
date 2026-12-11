import { z } from 'zod';

export const roomIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/u);

export function parseRoomId(roomId: string): string | null {
  const parsed = roomIdSchema.safeParse(roomId);
  if (!parsed.success) {
    return null;
  }

  return parsed.data;
}

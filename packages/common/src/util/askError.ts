import { askTextMaxLength } from '../validation/rpc.ts';

export function askClientError(message: string): string {
  if (message.includes('invalid ask')) {
    return `Ask is limited to ${askTextMaxLength} characters.`;
  }

  if (message.includes('spectators can watch')) {
    return 'Spectators can watch, not change the room.';
  }

  return 'Ask failed. Check the Room connection and try again.';
}

import z from 'zod';

export function readJson(encoded: string): string {
  const parsed = z.string().safeParse(JSON.parse(encoded));
  if (!parsed.success) {
    throw new Error('log line is not a string');
  }

  return parsed.data;
}

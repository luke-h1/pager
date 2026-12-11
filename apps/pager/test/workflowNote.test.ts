import { describe, expect, test } from 'vitest';
import {
  workflowApprovalNote,
  workflowDecisionNote,
} from '../src/room/workflowNote.ts';

describe('workflow decision note', () => {
  test('a declined rollback does not copy the model sentence', () => {
    const note = workflowDecisionNote(false);

    expect(note).not.toContain('hello');

    expect(note).toContain('does not need a roll back');
  });

  test('a rollback note does not copy the model sentence', () => {
    const note = workflowDecisionNote(true);

    expect(note).not.toContain('hello');

    expect(note).toContain('rolling back');
  });

  test('an approval note waits instead of rolling back', () => {
    const note = workflowApprovalNote();

    expect(note).toContain('Waiting for approval');

    expect(note).not.toContain('is rolling back');
  });
});

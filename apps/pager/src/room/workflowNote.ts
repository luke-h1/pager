export function workflowDecisionNote(suggestRollback: boolean): string {
  if (suggestRollback) {
    return 'Workflow asked Llama 3.3 and is rolling back.';
  }

  return 'Workflow asked Llama 3.3. The fault does not need a roll back.';
}

export function workflowApprovalNote(): string {
  return 'Workflow asked Llama 3.3. Waiting for approval before rolling back.';
}

import { beforeEach, describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('ask agent', () => {
  beforeEach(async ({ app }) => {
    await app.open('/room/demo');
  });

  test('sends a quiet prompt chip once the room is live', async ({
    screen,
  }) => {
    const prompt = screen.getByRole('button', 'What does this room watch?');
    await expect(prompt).toBeEnabled({ timeout: 30_000 });

    await prompt.tap();

    const asked = screen
      .getByRole('article')
      .filter({ hasText: 'What does this room watch?' });

    await expect(asked).toBeVisible({ timeout: 10_000 });

    await expect(asked.getByText('You')).toBeVisible();

    await expect(
      screen.getByRole('article').filter({ hasText: 'Thinking' }),
    ).toBeVisible({ timeout: 15_000 });

    await expect(
      screen.getByRole('article').filter({ hasText: 'Thinking' }),
    ).not.toBeVisible({ timeout: 60_000 });

    await expect(screen.getByRole('article')).toHaveCount(2);

    await expect(prompt).toBeVisible();
  });

  test('keeps Send disabled until the composer has text', async ({
    screen,
  }) => {
    await expect(
      screen.getByPlaceholder('Ask about rates, incidents, or roll back…', {
        exact: false,
      }),
    ).toBeEnabled({ timeout: 30_000 });

    await expect(screen.getByRole('button', 'Send')).toBeDisabled();

    await screen
      .getByPlaceholder('Ask about rates, incidents, or roll back…', {
        exact: false,
      })
      .fill('Should we roll back?');

    await expect(screen.getByRole('button', 'Send')).toBeEnabled();
  });

  test('opens the agent fix path from Ship a fault', async ({ screen }) => {
    await expect(
      screen.getByRole('button', 'Ship a fault', { visible: true }),
    ).toBeEnabled({ timeout: 30_000 });

    await screen.getByRole('button', 'Ship a fault', { visible: true }).tap();

    await expect(screen.getByRole('heading', 'Ship a fault')).toBeVisible();

    await expect(
      screen.getByRole('button', 'Ship and watch agent'),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'Ship and wait for approval'),
    ).toBeVisible();
  });
});

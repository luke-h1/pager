import { beforeEach, describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('dashboard', () => {
  beforeEach(async ({ app }) => {
    await app.open('/room/demo');
  });

  test('shows the war room shell', async ({ screen, browser }) => {
    await expect(screen.getByRole('heading', 'demo')).toBeVisible();

    await expect(screen.getByRole('region', 'How to try this')).toBeVisible();

    await expect(screen.getByRole('region', 'Rates')).toBeVisible();

    await expect(screen.getByRole('region', 'Request path')).toBeVisible();

    await expect(screen.getByRole('region', 'Timeline')).toBeVisible();

    await expect(screen.getByRole('region', 'Ask')).toBeVisible();

    await expect(
      screen.getByRole('button', 'Ship a fault', { visible: true }),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'Manual roll back', { visible: true }),
    ).toBeVisible();

    await expect(browser).toHaveURL('/room/demo');
  });

  test('shows Ask empty state and prompt chips', async ({ screen }) => {
    await expect(screen.getByRole('heading', 'Ask Llama 3.1')).toBeVisible();

    await expect(
      screen.getByPlaceholder('Ask about rates, incidents, or roll back…', {
        exact: false,
      }),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'Why might errors spike?'),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'What does this room watch?'),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'When should we roll back?'),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'How many incidents have occurred?'),
    ).toBeVisible();

    await expect(screen.getByRole('button', 'Send')).toBeDisabled();
  });

  test('opens the fault picker', async ({ screen }) => {
    await screen
      .getByRole('button', 'Ship a fault', { visible: true })
      .waitFor({ state: 'visible' });

    await expect(
      screen.getByRole('button', 'Ship a fault', { visible: true }),
    ).toBeEnabled({ timeout: 30_000 });

    await screen.getByRole('button', 'Ship a fault', { visible: true }).tap();

    await expect(screen.getByRole('heading', 'Ship a fault')).toBeVisible();

    await expect(screen.getByText('Random fault')).toBeVisible();

    await expect(screen.getByRole('radio', 'Random fault')).toBeChecked();

    await expect(screen.getByText('Checkout payment rejected')).toBeVisible();

    await expect(screen.getByText('Slow upstream')).toBeVisible();

    await expect(screen.getByText('Shop rate limit')).toBeVisible();

    await expect(screen.getByRole('button', 'Ship fault')).toBeVisible();

    await expect(
      screen.getByRole('button', 'Ship and wait for approval'),
    ).toBeVisible();

    await expect(
      screen.getByRole('button', 'Ship and watch agent'),
    ).toBeVisible();

    await expect(screen.getByRole('button', 'Cancel')).toBeVisible();
  });

  test('cancels the fault picker', async ({ screen }) => {
    await expect(
      screen.getByRole('button', 'Ship a fault', { visible: true }),
    ).toBeEnabled({ timeout: 30_000 });

    await screen.getByRole('button', 'Ship a fault', { visible: true }).tap();
    await screen.getByRole('heading', 'Ship a fault').waitFor();

    await screen.getByRole('button', 'Cancel').tap();

    await expect(screen.getByRole('heading', 'Ship a fault')).not.toBeVisible();

    await expect(screen.getByRole('heading', 'demo')).toBeVisible();
  });
});

import { describe, test } from '@e2e-dev/web';
import { expect } from 'e2e';

describe('home', () => {
  test('shows the landing', async ({ app, screen, browser }) => {
    await app.open('/');

    await expect(
      screen.getByRole('heading', 'An AI powered way to roll back bad deploys'),
    ).toBeVisible();

    await expect(screen.getByRole('link', 'Enter demo room')).toBeVisible();

    await expect(screen.getByRole('heading', 'Stack')).toBeVisible();

    await expect(screen.getByText('Cloudflare')).toBeVisible();

    await expect(
      screen.getByText('Managed Cloudflare infrastructure'),
    ).toBeVisible();

    await expect(browser).toHaveTitle('Pager');
  });

  test('enters the demo room from the landing', async ({
    app,
    screen,
    browser,
  }) => {
    await app.open('/');

    await screen.getByRole('link', 'Enter demo room').tap();

    await expect(browser).toHaveURL('/room/demo');

    await expect(screen.getByRole('heading', 'demo')).toBeVisible();
  });
});

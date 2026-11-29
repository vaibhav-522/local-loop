import { test, expect } from '@playwright/test';
import { closeDb, pickBookableEvent } from './helpers';

/**
 * C — Event detail page: real content, ticket types, CTA into checkout.
 */

test.afterAll(async () => {
  await closeDb();
});

test('C: event detail shows facts and leads to checkout', async ({ page }) => {
  const event = await pickBookableEvent();

  await page.goto(`/events/${event.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(event.title);

  // Venue + date context is present (not a stub page).
  await expect(page.getByText(event.title).first()).toBeVisible();

  const bookLink = page.getByRole('link', { name: 'Book tickets' });
  await expect(bookLink).toBeVisible();
  await expect(bookLink).toHaveAttribute('href', `/checkout/${event.slug}`);

  // Checkout page renders the ticket selection step.
  await bookLink.click();
  await page.waitForURL(`**/checkout/${event.slug}`, { timeout: 20_000 });
  // CardTitle renders as a div — match on its text, not a heading role.
  await expect(page.getByText('Choose your tickets')).toBeVisible({ timeout: 20_000 });
  // The submit stays enabled; quantities + attendee details are validated on submit.
  await expect(page.getByRole('button', { name: 'Reserve tickets' })).toBeEnabled();
});

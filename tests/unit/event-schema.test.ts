import { describe, expect, it } from 'vitest';
import { categoryFormSchema, eventFormSchema } from '@/schemas/event';

/** Minimal valid event payload so only the field under test can fail. */
function validEventInput(overrides: Record<string, unknown> = {}) {
  const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  return {
    title: 'Valid Event Title',
    summary: 'A summary that clears the ten character minimum comfortably.',
    description: 'A description that is comfortably longer than the fifty character minimum required by the schema.',
    categoryId: 'category-1',
    posterUrl: '',
    galleryImages: [] as { imageUrl: string }[],
    venueName: 'Test Venue',
    address: '12 Test Street',
    city: 'Pune',
    startAt: start.toISOString(),
    endAt: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
    cancellationPolicy: 'Standard cancellation policy text used by the schema tests.',
    ...overrides,
  };
}

describe('image URL validation', () => {
  it('accepts local /images/… paths and absolute https URLs', () => {
    expect(eventFormSchema.safeParse(validEventInput({ posterUrl: '/images/events/x.svg' })).success).toBe(true);
    expect(eventFormSchema.safeParse(validEventInput({ posterUrl: 'https://cdn.example.com/x.png' })).success).toBe(true);
    expect(eventFormSchema.safeParse(validEventInput({ posterUrl: '' })).success).toBe(true);
    expect(eventFormSchema.safeParse(validEventInput({ posterUrl: undefined })).success).toBe(true);
  });

  it('rejects script, data, http and protocol-relative URIs', () => {
    const hostile = [
      'javascript:alert(document.cookie)',
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'http://evil.example.com/x.png',
      '//evil.example.com/x.png',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
    ];
    for (const posterUrl of hostile) {
      expect(eventFormSchema.safeParse(validEventInput({ posterUrl })).success).toBe(false);
    }
  });

  it('applies the same rule to gallery images and category images', () => {
    const badGallery = eventFormSchema.safeParse(
      validEventInput({
        galleryImages: [{ imageUrl: 'javascript:alert(1)' }],
      }),
    );
    expect(badGallery.success).toBe(false);

    const badCategory = categoryFormSchema.safeParse({
      name: 'Test Category',
      slug: 'test-category',
      imageUrl: 'data:text/html,<script>alert(1)</script>',
    });
    expect(badCategory.success).toBe(false);

    const goodCategory = categoryFormSchema.safeParse({
      name: 'Test Category',
      slug: 'test-category',
      imageUrl: '/images/placeholders/default.svg',
    });
    expect(goodCategory.success).toBe(true);
  });
});

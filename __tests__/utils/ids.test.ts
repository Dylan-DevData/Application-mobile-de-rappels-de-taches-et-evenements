import { createId } from '@/utils/ids';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('utils/ids', () => {
  it('génère un UUID v4 valide', () => {
    expect(createId()).toMatch(UUID_V4_REGEX);
  });

  it('génère des identifiants uniques', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => createId()));
    expect(ids.size).toBe(1000);
  });
});

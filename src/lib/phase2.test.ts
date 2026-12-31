import { describe, expect, it } from 'vitest';
import { hashPin, isValidPin, verifyPin } from './pin';
import { canApplyRemoteRecord, hasHandoverConflict } from './sync';

describe('Phase 2: handover conflict detection (base_updated_at)', () => {
  it('does NOT trigger a false conflict on a second edit of the same handover', () => {
    const conflict = hasHandoverConflict({
      remoteUpdatedAt: '2026-12-30T10:00:00Z',
      remoteSummary: 'First edit',
      remoteWatchOuts: '',
      incomingBaseUpdatedAt: '2026-12-30T10:00:00Z',
      incomingSummary: 'Second edit by same/next resident',
      incomingWatchOuts: 'Monitor temp',
    });
    expect(conflict).toBe(false);
  });

  it('triggers a true conflict when remote changed after local base_updated_at', () => {
    const conflict = hasHandoverConflict({
      remoteUpdatedAt: '2026-12-30T10:15:00Z',
      remoteSummary: 'Other doctor edit',
      remoteWatchOuts: '',
      incomingBaseUpdatedAt: '2026-12-30T10:00:00Z',
      incomingSummary: 'My offline edit',
      incomingWatchOuts: '',
    });
    expect(conflict).toBe(true);
  });

  it('ignores identical text even if timestamps differ', () => {
    const conflict = hasHandoverConflict({
      remoteUpdatedAt: '2026-12-30T10:15:00Z',
      remoteSummary: 'Same text',
      remoteWatchOuts: 'Same watch',
      incomingBaseUpdatedAt: '2026-12-30T10:00:00Z',
      incomingSummary: 'Same text',
      incomingWatchOuts: 'Same watch',
    });
    expect(conflict).toBe(false);
  });
});

describe('Phase 2: protect unsent local edits during cloud pull', () => {
  it('skips remote overwrites for entities currently in sync_queue', () => {
    const pending = new Set(['patient:p1', 'handover:h2']);
    expect(canApplyRemoteRecord('patient', 'p1', pending)).toBe(false);
    expect(canApplyRemoteRecord('handover', 'h2', pending)).toBe(false);
    expect(canApplyRemoteRecord('patient', 'p2', pending)).toBe(true);
    expect(canApplyRemoteRecord('task', 't1', pending)).toBe(true);
  });
});

describe('Phase 2: local PIN hashing & verification', () => {
  it('validates 4-6 digit PINs only', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
    expect(isValidPin('12ab')).toBe(false);
  });

  it('hashes and verifies PINs without storing plaintext', async () => {
    const hash = await hashPin('4829');
    expect(hash).not.toBe('4829');
    expect(await verifyPin('4829', hash)).toBe(true);
    expect(await verifyPin('0000', hash)).toBe(false);
  });
});

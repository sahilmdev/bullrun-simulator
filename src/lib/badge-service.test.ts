import { checkAndAwardBadges } from './badge-service';

describe('checkAndAwardBadges (client wrapper)', () => {
  const toast = jest.fn();

  beforeEach(() => {
    toast.mockClear();
    (global as any).fetch = jest.fn();
  });

  it('POSTs to the server check-badges route and toasts each award', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ awarded: [{ id: 'first_trade', title: 'First Trade', reward: 500 }] }),
    });
    const ids = await checkAndAwardBadges('user@example.com', toast);
    expect(global.fetch).toHaveBeenCalledWith('/api/users/user%40example.com/check-badges', { method: 'POST' });
    expect(ids).toEqual(['first_trade']);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('never writes user data from the client', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ awarded: [] }) });
    await checkAndAwardBadges('u1', toast);
    for (const [, init] of (global.fetch as jest.Mock).mock.calls) {
      expect(init?.method).not.toBe('PATCH');
    }
  });

  it('returns [] on server error', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false });
    expect(await checkAndAwardBadges('u1', toast)).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
  });
});

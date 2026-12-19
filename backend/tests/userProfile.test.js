jest.mock('../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const supabaseService = require('../src/services/supabaseService');

describe('supabaseService.createUserProfile', () => {
  let insert;

  beforeEach(() => {
    insert = jest.fn().mockResolvedValue({ data: { id: 'user-1' }, error: null });
    supabaseService.supabase = { from: jest.fn(() => ({ insert })) };
  });

  it('never sends the email column: user_profiles has none', async () => {
    await supabaseService.createUserProfile('user-1', { display_name: 'Reader', email: 'reader@example.com' });

    expect(insert).toHaveBeenCalledWith({ id: 'user-1', display_name: 'Reader' });
  });

  it('falls back to the email for the display name', async () => {
    await supabaseService.createUserProfile('user-1', { email: 'reader@example.com' });

    expect(insert).toHaveBeenCalledWith({ id: 'user-1', display_name: 'reader@example.com' });
  });
});

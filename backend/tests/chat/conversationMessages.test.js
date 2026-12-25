jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const supabaseService = require('../../src/services/supabaseService');

it('reads every message of a conversation longer than one response', async () => {
  const rows = Array.from({ length: 1500 }, (_, i) => ({ id: i }));
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }),
  };
  supabaseService.supabase = { from: () => query };

  const messages = await supabaseService.getConversationMessages('c1');

  expect(messages).toHaveLength(1500);
  expect(messages.at(-1)).toEqual({ id: 1499 });
});

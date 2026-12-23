// In-memory stand-ins for the daily-cap RPCs, spread into fakeSupabase
function fakeQuota(state) {
  let ids = 0;
  const planOf = (userId) => state.plans.get(state.subscriptions.get(userId)?.plan_id || 'free');
  const sameUsage = (u, userId, extractionId) => u.user_id === userId && u.extraction_id === extractionId;

  const held = (text, voice) => (u) => !u.settled && u.text_sha256 === text && u.voice_hash === voice;

  return {
    countExtractionPages: jest.fn(async (userId, date) => state.extractionUsage.filter((u) => u.user_id === userId && u.usage_date === date).length),
    reserveGenerationSeconds: jest.fn(async (userId, bookId, voiceHash, texts, seconds, multiplier) => {
      const cap = planOf(userId).daily_minutes * 60 * multiplier;
      let used = state.generationUsage.filter((u) => u.user_id === userId && u.usage_date === state.today).reduce((sum, u) => sum + u.seconds, 0);
      return texts.filter((text, i) => {
        if (state.generationUsage.some(held(text, voiceHash))) return true;
        if (used >= cap) return false;
        state.generationUsage.push({ user_id: userId, usage_date: state.today, text_sha256: text, voice_hash: voiceHash, book_id: bookId, seconds: seconds[i], settled: false });
        used += seconds[i];
        return true;
      });
    }),
    settleGenerationUsage: jest.fn(async (text, voice, seconds) => {
      state.generationUsage.filter(held(text, voice)).forEach((u) => Object.assign(u, { seconds, settled: true }));
    }),
    releaseGenerationUsage: jest.fn(async (text, voice) => {
      state.generationUsage = state.generationUsage.filter((u) => !held(text, voice)(u));
    }),
    releaseBookGenerationUsage: jest.fn(async (bookId) => {
      state.generationUsage = state.generationUsage.filter((u) => u.settled || u.book_id !== bookId);
    }),
    reserveListenSeconds: jest.fn(async (userId, bookId, seconds) => {
      const plan = planOf(userId);
      const limitSeconds = plan.daily_minutes * 60;
      const used = state.listenUsage
        .filter((u) => u.user_id === userId && u.usage_date === state.today && u.charged)
        .reduce((sum, u) => sum + u.seconds, 0);
      if (used >= limitSeconds) return { allowed: false, usedSeconds: used, limitSeconds, plan: plan.id };
      const id = `held-${++ids}`;
      state.listenUsage.push({ id, user_id: userId, book_id: bookId, seconds, charged: true, usage_date: state.today });
      return { allowed: true, id, usedSeconds: used + seconds, limitSeconds, plan: plan.id };
    }),
    setListenUsageSeconds: jest.fn(async (id, seconds) => {
      state.listenUsage.find((u) => u.id === id).seconds = seconds;
    }),
    deleteListenUsage: jest.fn(async (id) => {
      state.listenUsage = state.listenUsage.filter((u) => u.id !== id);
    }),
    recordChatQuestion: jest.fn(async (userId, limit) => {
      const asked = state.chatUsage.filter((q) => q.user_id === userId && q.usage_date === state.today);
      if (asked.length >= limit) return null;
      const id = `question-${++ids}`;
      state.chatUsage.push({ id, user_id: userId, usage_date: state.today });
      return id;
    }),
    deleteChatQuestion: jest.fn(async (id) => {
      state.chatUsage = state.chatUsage.filter((q) => q.id !== id);
    }),
    reserveExtractionPages: jest.fn(async (userId, extractionId, pages, limit) => {
      const today = () => state.extractionUsage.filter((u) => u.user_id === userId && u.usage_date === state.today);
      const taken = (n) => today().some((u) => sameUsage(u, userId, extractionId) && u.page_number === n);
      const fresh = pages.filter((n) => !taken(n)).slice(0, Math.max(limit - today().length, 0));
      state.extractionUsage.push(...fresh.map((n) => ({ user_id: userId, usage_date: state.today, extraction_id: extractionId, page_number: n })));
      return pages.filter(taken);
    }),
    deleteExtractionUsage: jest.fn(async (userId, extractionId, pages) => {
      state.extractionUsage = state.extractionUsage.filter((u) => !(sameUsage(u, userId, extractionId) && pages.includes(u.page_number)));
    }),
  };
}

module.exports = fakeQuota;

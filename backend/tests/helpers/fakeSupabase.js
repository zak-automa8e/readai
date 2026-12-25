// In-memory stand-in for the supabaseService methods the extraction pipeline uses.
// Mirrors the constraints that matter: page_text.page_id unique, segments unique (extraction_id, seq),
// one live extraction per (content, prompt version, model), job idempotency_key unique, and
// replace_segments' compare-and-set on segment_version.
function createFakeSupabase() {
  let ids = 0;
  const nextId = (prefix) => `${prefix}-${++ids}`;
  const state = {};

  const fake = {
    initialized: true,
    state,

    reset() {
      ids = 0;
      Object.assign(state, {
        books: new Map(),
        userBooks: [],
        profiles: new Map(),
        ratings: [],
        reports: [],
        extractions: new Map(),
        pages: [],
        pageTexts: new Map(),
        segments: [],
        jobs: [],
        costs: [],
        files: new Map(),
        failNextExtractionUpdate: false,
        failNextReplace: false,
        segmentAudio: [],
        skipOverrides: [],
        plans: new Map([
          ['free', { id: 'free', name: 'Free', daily_minutes: 1, price_cents: 0, currency: 'usd' }],
          ['basic', { id: 'basic', name: 'Basic', daily_minutes: 3, price_cents: 500, currency: 'usd' }],
          ['pro', { id: 'pro', name: 'Pro', daily_minutes: 7, price_cents: 1500, currency: 'usd' }],
        ]),
        subscriptions: new Map(),
        pagesAhead: new Map(),
        listenUsage: [],
        chatUsage: [],
        extractionUsage: [],
        generationUsage: [],
        today:new Date().toISOString().slice(0, 10), // record_clip_listen's UTC day
      });
    },

    deleteBookOutlines: jest.fn(async () => {}),

    // ---- helpers for tests
    addBook(book) {
      const row = { mode: 'listen', total_pages: null, content_sha256: null, pdf_url: 'https://example.test/book.pdf', user_id: 'user-1', ...book };
      state.books.set(row.id, row);
      return row;
    },
    addPages(bookId, total) {
      for (let n = 1; n <= total; n++) state.pages.push({ id: `page-${bookId}-${n}`, book_id: bookId, page_number: n });
    },
    pageId(bookId, n) {
      return state.pages.find((p) => p.book_id === bookId && p.page_number === n).id;
    },
    landPage(extraction, bookId, n, { blocks, pageType = null }) {
      const pageId = fake.pageId(bookId, n);
      state.pageTexts.set(pageId, {
        page_id: pageId,
        extraction_id: extraction.id,
        prompt_version: extraction.prompt_version,
        model: extraction.model,
        blocks,
        page_type: pageType,
        validation: { spokenChars: 100 },
      });
    },
    segmentsOf(extractionId) {
      return state.segments.filter((s) => s.extraction_id === extractionId).sort((a, b) => a.seq - b.seq);
    },

    // ---- supabaseService surface
    getBookById: jest.fn(async (id) => {
      const book = state.books.get(id);
      if (!book) throw Object.assign(new Error('not found'), { code: 'PGRST116' });
      return { ...book };
    }),
    updateBook: jest.fn(async (id, updates) => {
      Object.assign(state.books.get(id), updates);
      return { ...state.books.get(id) };
    }),
    getBookVoiceClips: jest.fn(async () => []),
    ensureUserHasBookAccess: jest.fn(async (userId, bookId) => {
      const book = state.books.get(bookId);
      return Boolean(book && (book.user_id === userId || state.userBooks.some((u) => u.user_id === userId && u.book_id === bookId)));
    }),
    getUserBook: jest.fn(async (userId, bookId) => state.userBooks.find((u) => u.user_id === userId && u.book_id === bookId) || null),
    ...require('./fakeDiscover')(state),
    ...require('./fakeSharedLibrary')(state),
    ...require('./fakeFeedback')(state),
    ...require('./fakeReading')(state),
    countOtherReaders: jest.fn(async (bookId, userId) => state.userBooks.filter((u) => u.book_id === bookId && u.user_id !== userId).length),
    getListenPagesAhead: jest.fn(async (userId) => state.pagesAhead.get(userId) ?? null),
    setListenPagesAhead: jest.fn(async (userId, pagesAhead) => { state.pagesAhead.set(userId, pagesAhead); }),
    setUserBookMode: jest.fn(async (userId, bookId, mode) => {
      const userBook = state.userBooks.find((u) => u.user_id === userId && u.book_id === bookId);
      if (userBook) userBook.mode = mode;
    }),

    getLiveExtraction: jest.fn(async (sha, promptVersion, model) => {
      const rows = [...state.extractions.values()].filter((e) => e.content_sha256 === sha
        && e.prompt_version === promptVersion && e.model === model && e.status !== 'failed');
      return rows.length ? { ...rows[rows.length - 1] } : null;
    }),
    getExtractionById: jest.fn(async (id) => (state.extractions.has(id) ? { ...state.extractions.get(id) } : null)),
    createExtraction: jest.fn(async (row) => {
      const clash = [...state.extractions.values()].some((e) => e.content_sha256 === row.content_sha256
        && e.prompt_version === row.prompt_version && e.model === row.model && e.status !== 'failed');
      if (clash) throw Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
      const extraction = {
        id: nextId('ext'),
        status: 'queued',
        dpi: 200,
        pages_total: null,
        pages_done: 0,
        pages_failed: 0,
        finalized_through_page: 0,
        built_runs: [],
        segment_version: 0,
        started_at: null,
        finished_at: null,
        error: null,
        ...row,
      };
      state.extractions.set(extraction.id, extraction);
      return { ...extraction };
    }),
    updateExtraction: jest.fn(async (id, updates, { expectFinalizedThrough } = {}) => {
      if (state.failNextExtractionUpdate) {
        state.failNextExtractionUpdate = false;
        throw new Error('simulated crash before the extraction update');
      }
      const row = state.extractions.get(id);
      if (!row) return null;
      if (expectFinalizedThrough !== undefined && row.finalized_through_page !== expectFinalizedThrough) return null;
      Object.assign(row, updates);
      return { ...row };
    }),

    getPageIdMap: jest.fn(async (bookId, from, to) => new Map(state.pages
      .filter((p) => p.book_id === bookId && p.page_number >= from && p.page_number <= to)
      .map((p) => [p.page_number, p.id]))),
    insertPagesBulk: jest.fn(async (bookId, total) => {
      let added = 0;
      for (let n = 1; n <= total; n++) {
        if (!state.pages.some((p) => p.book_id === bookId && p.page_number === n)) {
          state.pages.push({ id: `page-${bookId}-${n}`, book_id: bookId, page_number: n });
          added += 1;
        }
      }
      return added;
    }),
    getPageTextsByPageIds: jest.fn(async (pageIds) => pageIds.filter((id) => state.pageTexts.has(id)).map((id) => ({ ...state.pageTexts.get(id) }))),
    upsertPageTextBlocks: jest.fn(async (pageId, fields) => {
      state.pageTexts.set(pageId, { ...(state.pageTexts.get(pageId) || {}), page_id: pageId, ...fields });
      return { id: `pt-${pageId}`, page_id: pageId };
    }),
    attachPageTextToExtraction: jest.fn(async (pageId, extractionId) => {
      state.pageTexts.get(pageId).extraction_id = extractionId;
    }),
    pageNumberOf(pageId) {
      return state.pages.find((p) => p.id === pageId).page_number;
    },
    getDonePageNumbers: jest.fn(async (extractionId, after = 0) => [...state.pageTexts.values()]
      .filter((t) => t.extraction_id === extractionId)
      .map((t) => fake.pageNumberOf(t.page_id))
      .filter((n) => n > after)
      .sort((a, b) => a - b)),
    countDonePages: jest.fn(async (extractionId) => [...state.pageTexts.values()].filter((t) => t.extraction_id === extractionId).length),
    getPageBlocksRange: jest.fn(async (extractionId, from, to) => [...state.pageTexts.values()]
      .filter((t) => t.extraction_id === extractionId)
      .map((t) => ({ page: fake.pageNumberOf(t.page_id), blocks: t.blocks || [], pageType: t.page_type || null }))
      .filter((p) => p.page >= from && p.page <= to)
      .sort((a, b) => a.page - b.page)),
    getSpokenCharSample: jest.fn(async () => []),

    getSegmentBefore: jest.fn(async (extractionId, seq) => {
      const rows = fake.segmentsOf(extractionId).filter((s) => s.seq < seq);
      return rows.length ? { ...rows[rows.length - 1] } : null;
    }),
    getSegmentsTouching: jest.fn(async (extractionId, fromPage, toPage) => fake.segmentsOf(extractionId)
      .filter((s) => s.start_page <= toPage && s.end_page >= fromPage)
      .map(({ seq, start_page, end_page, status }) => ({ seq, start_page, end_page, status }))),
    // replace_segments: compare-and-set on segment_version, then the region's rows swap in one go;
    // a surviving seq keeps its id. failNextReplace simulates a crash before the transaction commits.
    replaceSegments: jest.fn(async (extractionId, { fromPage, toPage, rows, builtRuns, expectVersion }) => {
      if (state.failNextReplace) {
        state.failNextReplace = false;
        throw new Error('simulated crash before replace_segments committed');
      }
      const extraction = state.extractions.get(extractionId);
      if ((extraction.segment_version || 0) !== expectVersion) {
        throw Object.assign(new Error('segment_version_conflict'), { code: 'SEGMENT_VERSION_CONFLICT' });
      }
      extraction.segment_version = expectVersion + 1;
      extraction.built_runs = builtRuns;
      const keep = new Set(rows.map((r) => r.seq));
      state.segments = state.segments.filter((s) => s.extraction_id !== extractionId
        || s.start_page < fromPage || s.start_page > toPage || keep.has(s.seq));
      for (const row of rows) {
        const existing = state.segments.find((s) => s.extraction_id === extractionId && s.seq === row.seq);
        if (existing) Object.assign(existing, row);
        else state.segments.push({ id: nextId('seg'), ...row });
      }
      return extraction.segment_version;
    }),
    getSegmentHashes: jest.fn(async (extractionId) => fake.segmentsOf(extractionId)
      .map((s) => ({ seq: s.seq, end_page: s.end_page, text_sha256: s.text_sha256 }))),
    getSegments: jest.fn(async (extractionId, { fromPage = 1, limit = 200 } = {}) => fake.segmentsOf(extractionId)
      .filter((s) => s.end_page >= fromPage)
      .slice(0, limit)),
    getSegmentCharCounts: jest.fn(async (extractionId) => fake.segmentsOf(extractionId)
      .map((s) => ({ seq: s.seq, char_count: s.char_count, end_page: s.end_page }))),

    enqueueJobs: jest.fn(async (rows) => {
      const inserted = [];
      for (const row of rows) {
        if (state.jobs.some((j) => j.idempotency_key === row.idempotency_key)) continue;
        const job = { id: nextId('job'), status: 'queued', attempts: 0, max_attempts: 5, payload: {}, created_at: new Date().toISOString(), ...row };
        state.jobs.push(job);
        inserted.push({ id: job.id, idempotency_key: job.idempotency_key });
      }
      return inserted;
    }),
    getExtractionJobs: jest.fn(async (extractionId) => state.jobs.filter((j) => j.extraction_id === extractionId && j.kind === 'extract_pages').map((j) => ({ ...j }))),

    recordProcessingCost: jest.fn(async (userId, cost) => {
      state.costs.push({ user_id: userId, ...cost });
      return cost;
    }),
    uploadFile: jest.fn(async (bucket, path, buffer) => {
      state.files.set(path, buffer);
      return { path };
    }),
    createSignedUrl: jest.fn(async (bucket, path) => `https://signed.test/${path}`),
    downloadFile: jest.fn(async () => Buffer.from('%PDF-1.4 private')),
    removeFiles: jest.fn(async (bucket, paths) => paths.forEach((p) => state.files.delete(p))),
    getFileUrl: jest.fn((bucket, path) => `https://public.test/${bucket}/${path}`),

    // ---- segment audio, listening window, plans (story 5)
    // Mirrors: segment_audio UNIQUE (text_sha256, voice_snapshot_sha256); record_clip_listen's rules
    addSegment(row) {
      const segment = { id: nextId('seg'), status: 'final', footnote_markers: [], sentence_offsets: [], ...row };
      state.segments.push(segment);
      return segment;
    },
    audioRow(textSha256, voiceHash) {
      return state.segmentAudio.find((r) => r.text_sha256 === textSha256 && r.voice_snapshot_sha256 === voiceHash) || null;
    },
    subscribe(userId, planId, extra = {}) {
      state.subscriptions.set(userId, { user_id: userId, plan_id: planId, status: 'active', ends_at: null, ...extra });
    },

    getSegmentsByIds: jest.fn(async (extractionId, ids) => fake.segmentsOf(extractionId)
      .filter((s) => ids.includes(s.id))
      .map((s) => ({ id: s.id, seq: s.seq, text_sha256: s.text_sha256 }))),
    getSegmentById: jest.fn(async (id) => {
      const row = state.segments.find((s) => s.id === id);
      return row ? { ...row } : null;
    }),
    getSegmentsFromSeq: jest.fn(async (extractionId, fromSeq, limit = 100) => fake.segmentsOf(extractionId)
      .filter((s) => s.seq >= fromSeq)
      .slice(0, limit)
      .map((s) => ({ ...s }))),
    getPageTypes: jest.fn(async (extractionId) => new Map([...state.pageTexts.values()]
      .filter((t) => t.extraction_id === extractionId)
      .map((t) => [fake.pageNumberOf(t.page_id), t.page_type || null]))),
    getPageSkipOverrides: jest.fn(async (userId, bookId) => new Map(state.skipOverrides
      .filter((o) => o.user_id === userId && o.book_id === bookId)
      .map((o) => [o.page_number, o.skip]))),
    findAccessibleBookByContent: jest.fn(async (userId, sha) => {
      const books = [...state.books.values()].filter((b) => b.content_sha256 === sha);
      const own = books.find((b) => b.user_id === userId);
      if (own) return { ...own };
      const ref = books.find((b) => state.userBooks.some((u) => u.user_id === userId && u.book_id === b.id));
      return ref ? { ...ref } : null;
    }),

    getSegmentAudioRows: jest.fn(async (voiceHash, textHashes) => state.segmentAudio
      .filter((r) => r.voice_snapshot_sha256 === voiceHash && textHashes.includes(r.text_sha256))
      .map((r) => ({ ...r }))),
    getSegmentAudio: jest.fn(async (textHash, voiceHash) => {
      const row = fake.audioRow(textHash, voiceHash);
      return row ? { ...row } : null;
    }),
    insertSegmentAudioPending: jest.fn(async (rows) => {
      for (const row of rows) {
        if (fake.audioRow(row.text_sha256, row.voice_snapshot_sha256)) continue;
        state.segmentAudio.push({ id: nextId('sa'), error: null, audio_url: null, duration_seconds: null, ...row, status: 'pending' });
      }
    }),
    updateSegmentAudio: jest.fn(async (textHash, voiceHash, updates, { onlyStatus, unlessStatus } = {}) => {
      const row = fake.audioRow(textHash, voiceHash);
      if (!row) return null;
      if (onlyStatus && row.status !== onlyStatus) return null;
      if (unlessStatus && row.status === unlessStatus) return null;
      Object.assign(row, updates);
      return { ...row };
    }),
    getJobsByKeys: jest.fn(async (keys) => state.jobs.filter((j) => keys.includes(j.idempotency_key)).map((j) => ({ ...j }))),
    getJobsByKeyPrefix: jest.fn(async (prefix) => state.jobs.filter((j) => j.idempotency_key.startsWith(prefix)).map((j) => ({ ...j }))),
    wakeQueuedJobs: jest.fn(async (extractionId, kind) => {
      const woken = state.jobs.filter((j) => j.extraction_id === extractionId && j.kind === kind && j.status === 'queued');
      woken.forEach((j) => { j.run_after = new Date().toISOString(); });
      return woken.length;
    }),

    getSubscription: jest.fn(async (userId) => {
      const sub = state.subscriptions.get(userId);
      return sub ? { ...sub, plans: { ...state.plans.get(sub.plan_id) } } : null;
    }),
    getPlan: jest.fn(async (id) => (state.plans.has(id) ? { ...state.plans.get(id) } : null)),
    listPlans: jest.fn(async () => [...state.plans.values()].map((plan) => ({ ...plan }))),
    getListenSecondsOn: jest.fn(async (userId, date) => state.listenUsage
      .filter((u) => u.user_id === userId && u.usage_date === date && u.charged)
      .reduce((sum, u) => sum + Number(u.seconds), 0)),
    listVoiceListenUsage: jest.fn(async (userId) => state.listenUsage
      .filter((u) => u.user_id === userId)
      .map((u) => ({
        segment_audio_id: u.segment_audio_id,
        book_id: u.book_id,
        seconds: u.seconds,
        first_heard_at: u.first_heard_at || null,
        segment_audio: { voice_snapshot_sha256: state.segmentAudio.find((r) => r.id === u.segment_audio_id)?.voice_snapshot_sha256 },
      }))),
    // Mirrors record_clip_listen: only a clip this user requested and has not heard before is charged; others are recorded free
    recordClipListen: jest.fn(async (userId, clipId, bookId) => {
      const sub = state.subscriptions.get(userId);
      const active = sub && sub.status === 'active' && (!sub.ends_at || Date.parse(sub.ends_at) > Date.now());
      const plan = state.plans.get(active ? sub.plan_id : 'free');
      const limitSeconds = plan.daily_minutes * 60;
      const used = state.listenUsage.filter((u) => u.user_id === userId && u.usage_date === state.today && u.charged).reduce((sum, u) => sum + Number(u.seconds), 0);
      const out = (allowed, counted, usedSeconds) => ({ allowed, counted, usedSeconds, limitSeconds, plan: plan.id });
      const clip = state.segmentAudio.find((r) => r.id === clipId);
      if (state.listenUsage.some((u) => u.user_id === userId && u.segment_audio_id === clipId)) return out(true, false, used);
      if (!clip) return out(true, false, used);
      const seconds = Number(clip.duration_seconds || 0);
      const row = (charged) => state.listenUsage.push({ user_id: userId, segment_audio_id: clipId, book_id: bookId, seconds, charged, usage_date: state.today });
      if (clip.requested_by !== userId) {
        row(false);
        return out(true, false, used);
      }
      if (used >= limitSeconds) return out(false, false, used);
      row(true);
      return out(true, true, used + seconds);
    }),
    ...require('./fakeQuota')(state),
    ...require('./fakeCoverage')(state),
    ...require('./fakeTombstones')(state), // last: its findAccessibleBookByContent skips deleted books
  };

  fake.reset();
  return fake;
}

module.exports = createFakeSupabase;

/** Audio pipeline: segment audio, the listening window, plans and daily usage (spec §3, §5.3, O12). Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class ListeningStore {
  // ---- Audio pipeline: segment audio, listening window, plans and daily usage (spec §3, §5.3, O12) ----

  // Segments of one extraction by id, in seq order (ids from another extraction are left out)
  async getSegmentsByIds(extractionId, segmentIds) {
    if (!segmentIds.length) return [];
    const { data, error } = await this.adminClient
      .from('segments')
      .select('id, seq, text_sha256')
      .eq('extraction_id', extractionId)
      .in('id', segmentIds)
      .order('seq', { ascending: true });
    if (error) throw error;
    return data;
  }

  async getSegmentById(segmentId) {
    const { data, error } = await this.adminClient
      .from('segments')
      .select('*')
      .eq('id', segmentId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  // Segments with seq >= fromSeq, in seq order
  async getSegmentsFromSeq(extractionId, fromSeq, limit = 100) {
    const { data, error } = await this.adminClient
      .from('segments')
      .select('id, seq, role, start_page, end_page, parts, text_sha256, char_count, status')
      .eq('extraction_id', extractionId)
      .gte('seq', fromSeq)
      .order('seq', { ascending: true })
      .limit(limit);
    if (error) throw error;
    return data;
  }

  // page_number → page_type for every page this extraction has text for
  async getPageTypes(extractionId) {
    const rows = await this.selectAll(() => this.adminClient
      .from('page_text')
      .select('id, page_type, pages!inner(page_number)')
      .eq('extraction_id', extractionId)
      .order('id', { ascending: true }));
    return new Map(rows.map((row) => [row.pages.page_number, row.page_type || null]));
  }

  // page_number → skip for one listener and book (O8)
  async getPageSkipOverrides(userId, bookId) {
    const { data, error } = await this.adminClient
      .from('page_skip_overrides')
      .select('page_number, skip')
      .eq('user_id', userId)
      .eq('book_id', bookId);
    if (error) throw error;
    return new Map(data.map((row) => [row.page_number, row.skip]));
  }

  /**
   * A book with this PDF content that the user owns or has in their library (own books first),
   * or null.
   */
  async findAccessibleBookByContent(userId, contentSha256) {
    const { data: own, error: ownError } = await this.adminClient
      .from('books')
      .select('*')
      .eq('content_sha256', contentSha256)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(1);
    if (ownError) throw ownError;
    if (own.length) return own[0];

    const { data: refs, error } = await this.adminClient
      .from('user_books')
      .select('book_id, books!inner(content_sha256)')
      .eq('user_id', userId)
      .eq('books.content_sha256', contentSha256)
      .is('books.deleted_at', null)
      .limit(1);
    if (error) throw error;
    return refs.length ? this.getBookById(refs[0].book_id) : null;
  }

  async getSegmentAudioRows(voiceSnapshotSha256, textSha256s) {
    const rows = [];
    const unique = [...new Set(textSha256s)];
    for (let i = 0; i < unique.length; i += 50) {
      const { data, error } = await this.adminClient
        .from('segment_audio')
        .select('*')
        .eq('voice_snapshot_sha256', voiceSnapshotSha256)
        .in('text_sha256', unique.slice(i, i + 50));
      if (error) throw error;
      rows.push(...data);
    }
    return rows;
  }

  async getSegmentAudio(textSha256, voiceSnapshotSha256) {
    const { data, error } = await this.adminClient
      .from('segment_audio')
      .select('*')
      .eq('text_sha256', textSha256)
      .eq('voice_snapshot_sha256', voiceSnapshotSha256)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  // Insert pending clip rows; a row whose (text, voice) exists already is left as it is
  async insertSegmentAudioPending(rows) {
    if (!rows.length) return;
    const { error } = await this.adminClient
      .from('segment_audio')
      .upsert(rows.map((row) => ({ ...row, status: 'pending' })), {
        onConflict: 'text_sha256,voice_snapshot_sha256',
        ignoreDuplicates: true,
      });
    if (error) throw error;
  }

  /**
   * Update one clip row. `onlyStatus` applies the update only while the row has that status,
   * `unlessStatus` only while it does not. Returns the updated row, or null when nothing matched.
   */
  async updateSegmentAudio(textSha256, voiceSnapshotSha256, updates, { onlyStatus, unlessStatus } = {}) {
    let query = this.adminClient
      .from('segment_audio')
      .update(updates)
      .eq('text_sha256', textSha256)
      .eq('voice_snapshot_sha256', voiceSnapshotSha256);
    if (onlyStatus) query = query.eq('status', onlyStatus);
    if (unlessStatus) query = query.neq('status', unlessStatus);
    const { data, error } = await query.select();
    if (error) throw error;
    return data[0] || null;
  }

  async getJobsByKeys(keys) {
    const rows = [];
    // Keys are ~140 chars: small batches keep the request URL short
    for (let i = 0; i < keys.length; i += 25) {
      const { data, error } = await this.adminClient
        .from('book_processing_jobs')
        .select('id, idempotency_key, status, created_at')
        .in('idempotency_key', keys.slice(i, i + 25));
      if (error) throw error;
      rows.push(...data);
    }
    return rows;
  }

  // Jobs whose idempotency key starts with `prefix` (hex, '-', ':' and letters only: no LIKE wildcards)
  async getJobsByKeyPrefix(prefix) {
    return this.selectAll(() => this.adminClient
      .from('book_processing_jobs')
      .select('id, idempotency_key, status, created_at')
      .like('idempotency_key', `${prefix}%`)
      .order('created_at', { ascending: true }));
  }

  // Make the queued jobs of one kind for an extraction claimable now; returns how many
  async wakeQueuedJobs(extractionId, kind) {
    const { data, error } = await this.adminClient
      .from('book_processing_jobs')
      .update({ run_after: new Date().toISOString() })
      .eq('extraction_id', extractionId)
      .eq('kind', kind)
      .eq('status', 'queued')
      .select('id');
    if (error) throw error;
    return data.length;
  }

  // The user's subscription row with its plan, or null
  async getSubscription(userId) {
    const { data, error } = await this.adminClient
      .from('subscriptions')
      .select('plan_id, status, ends_at, plans(id, name, daily_minutes)')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async getPlan(planId) {
    const { data, error } = await this.adminClient
      .from('plans')
      .select('id, name, daily_minutes')
      .eq('id', planId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  // Plans on offer, cheapest first (Settings lists them)
  async listPlans() {
    const { data, error } = await this.adminClient
      .from('plans')
      .select('id, name, daily_minutes, price_cents, currency')
      .eq('active', true)
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return data;
  }

  // Seconds charged toward the user's limit on one UTC day
  async getListenSecondsOn(userId, usageDate) {
    const rows = await this.selectAll(() => this.adminClient
      .from('listen_usage')
      .select('segment_audio_id, seconds')
      .eq('user_id', userId)
      .eq('usage_date', usageDate)
      .eq('charged', true)
      .order('segment_audio_id', { ascending: true }));
    return rows.reduce((sum, row) => sum + Number(row.seconds), 0);
  }

  // Every clip this user heard, charged or free, with its book and the voice it was voiced in (Voice Studio usage)
  async listVoiceListenUsage(userId) {
    return this.selectAll(() => this.adminClient
      .from('listen_usage')
      .select('segment_audio_id, book_id, seconds, first_heard_at, segment_audio!inner(voice_snapshot_sha256)')
      .eq('user_id', userId)
      .order('segment_audio_id', { ascending: true }));
  }

  /**
   * Count a clip toward today's limit (RPC record_clip_listen). Only a clip this user requested and
   * has not heard before is charged; any other clip is allowed free (and recorded uncharged for usage).
   * @returns {Promise<{allowed: boolean, counted: boolean, usedSeconds: number, limitSeconds: number, plan: string}>}
   */
  async recordClipListen(userId, clipId, bookId) {
    const { data, error } = await this.adminClient.rpc('record_clip_listen', { p_user: userId, p_clip: clipId, p_book: bookId });
    if (error) throw error;
    return data;
  }

  // Hold seconds of today's allowance before a paid call (RPC reserve_listen_seconds)
  async reserveListenSeconds(userId, bookId, seconds) {
    const { data, error } = await this.adminClient.rpc('reserve_listen_seconds', { p_user: userId, p_book: bookId, p_seconds: seconds });
    if (error) throw error;
    return data;
  }

  async setListenUsageSeconds(id, seconds) {
    const { error } = await this.adminClient.from('listen_usage').update({ seconds }).eq('id', id);
    if (error) throw error;
  }

  async deleteListenUsage(id) {
    const { error } = await this.adminClient.from('listen_usage').delete().eq('id', id);
    if (error) throw error;
  }

  // The new row's id, or null when `limit` questions were already asked today (RPC record_chat_question)
  async recordChatQuestion(userId, limit) {
    const { data, error } = await this.adminClient.rpc('record_chat_question', { p_user: userId, p_limit: limit });
    if (error) throw error;
    return data;
  }

  async deleteChatQuestion(id) {
    const { error } = await this.adminClient.from('chat_usage').delete().eq('id', id);
    if (error) throw error;
  }

  // The pages of `pages` today's limit allows (RPC reserve_extraction_pages)
  async reserveExtractionPages(userId, extractionId, pages, limit) {
    const { data, error } = await this.adminClient.rpc('reserve_extraction_pages', { p_user: userId, p_extraction: extractionId, p_pages: pages, p_limit: limit });
    if (error) throw error;
    return data;
  }

  async deleteExtractionUsage(userId, extractionId, pages) {
    const { error } = await this.adminClient.from('extraction_usage').delete()
      .eq('user_id', userId)
      .eq('extraction_id', extractionId)
      .in('page_number', pages);
    if (error) throw error;
  }

  async countExtractionPages(userId, usageDate) {
    const { count, error } = await this.adminClient.from('extraction_usage')
      .select('page_number', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('usage_date', usageDate);
    if (error) throw error;
    return count || 0;
  }

  // The texts that may be generated today (RPC reserve_generation_seconds)
  async reserveGenerationSeconds(userId, bookId, voiceHash, textHashes, seconds, multiplier) {
    const { data, error } = await this.adminClient.rpc('reserve_generation_seconds', {
      p_user: userId, p_book: bookId, p_voice: voiceHash, p_texts: textHashes, p_seconds: seconds, p_multiplier: multiplier,
    });
    if (error) throw error;
    return data;
  }

  async settleGenerationUsage(textSha256, voiceHash, seconds) {
    const { error } = await this.adminClient.from('generation_usage').update({ seconds, settled: true })
      .eq('text_sha256', textSha256).eq('voice_hash', voiceHash).eq('settled', false);
    if (error) throw error;
  }

  async releaseGenerationUsage(textSha256, voiceHash) {
    const { error } = await this.adminClient.from('generation_usage').delete()
      .eq('text_sha256', textSha256).eq('voice_hash', voiceHash).eq('settled', false);
    if (error) throw error;
  }

  async releaseBookGenerationUsage(bookId) {
    const { error } = await this.adminClient.from('generation_usage').delete().eq('book_id', bookId).eq('settled', false);
    if (error) throw error;
  }

  // The listener's "Prepare ahead" setting (listen-ahead spec story 3); null when there is no profile row
  async getListenPagesAhead(userId) {
    const { data, error } = await this.adminClient
      .from('user_profiles')
      .select('listen_pages_ahead')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    return data ? data.listen_pages_ahead : null;
  }

  async setListenPagesAhead(userId, pagesAhead) {
    const { error } = await this.adminClient
      .from('user_profiles')
      .update({ listen_pages_ahead: pagesAhead, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) throw error;
  }
}

module.exports = ListeningStore;

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

const ID_CHUNK = 50; // keeps `in (...)` filters inside the URL length limit

/** Bulk reads for "which pages are already voiced". Read-only. Mixed into SupabaseService (../supabaseService.js). */
class CoverageStore {
  async _selectIn(values, buildQuery) {
    const rows = [];
    for (const part of chunks(values, ID_CHUNK)) rows.push(...await this.selectAll(() => buildQuery(part)));
    return rows;
  }

  // The books among these that have a shared narrator voice. The voice holds the persona's prompt: server use only.
  async getNarratedBooks(bookIds) {
    return this._selectIn(bookIds, (ids) => this.adminClient
      .from('books')
      .select('id, content_sha256, narrator_voice')
      .in('id', ids)
      .not('narrator_voice', 'is', null)
      .order('id', { ascending: true }));
  }

  // Every ready clip of these voices
  async getReadyClips(voiceHashes) {
    return this._selectIn(voiceHashes, (hashes) => this.adminClient
      .from('segment_audio')
      .select('id, text_sha256, voice_snapshot_sha256, duration_seconds')
      .in('voice_snapshot_sha256', hashes)
      .eq('status', 'ready')
      .order('id', { ascending: true }));
  }

  async getLiveExtractions(contentSha256s, promptVersion, model) {
    return this._selectIn(contentSha256s, (shas) => this.adminClient
      .from('book_extractions')
      .select('id, content_sha256')
      .in('content_sha256', shas)
      .eq('prompt_version', promptVersion)
      .eq('model', model)
      .neq('status', 'failed')
      .order('id', { ascending: true }));
  }

  async getCoverageSegments(extractionIds) {
    return this._selectIn(extractionIds, (ids) => this.adminClient
      .from('segments')
      .select('extraction_id, seq, start_page, end_page, text_sha256, status')
      .in('extraction_id', ids)
      .order('extraction_id', { ascending: true })
      .order('seq', { ascending: true }));
  }

  // extraction_id, page_number and page_type of every page that has text
  async getCoveragePages(extractionIds) {
    const rows = await this._selectIn(extractionIds, (ids) => this.adminClient
      .from('page_text')
      .select('id, extraction_id, page_type, pages!inner(page_number)')
      .in('extraction_id', ids)
      .order('id', { ascending: true }));
    return rows.map((row) => ({ extraction_id: row.extraction_id, page_number: row.pages.page_number, page_type: row.page_type || null }));
  }
}

module.exports = CoverageStore;

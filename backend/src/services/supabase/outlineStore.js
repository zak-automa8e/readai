/** Book outlines for chat. Mixed into SupabaseService (../supabaseService.js); methods run on that instance. */
class OutlineStore {
  async getBookOutline(contentSha256) {
    const { data, error } = await this.adminClient
      .from('book_outlines')
      .select('sections, page_count')
      .eq('content_sha256', contentSha256)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async saveBookOutline(outline) {
    const { error } = await this.adminClient
      .from('book_outlines')
      .upsert(outline, { onConflict: 'content_sha256', ignoreDuplicates: true });
    if (error) throw error;
  }

  async deleteBookOutlines(bookId) {
    const { error } = await this.adminClient.from('book_outlines').delete().eq('book_id', bookId);
    if (error) throw error;
  }
}

module.exports = OutlineStore;

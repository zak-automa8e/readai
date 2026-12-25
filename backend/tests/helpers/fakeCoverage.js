// In-memory stand-in for CoverageStore.
function createFakeCoverage(state) {
  return {
    getNarratedBooks: jest.fn(async (bookIds) => [...state.books.values()]
      .filter((b) => bookIds.includes(b.id) && b.narrator_voice)
      .map(({ id, content_sha256, narrator_voice }) => ({ id, content_sha256, narrator_voice }))),
    getReadyClips: jest.fn(async (voiceHashes) => state.segmentAudio
      .filter((r) => voiceHashes.includes(r.voice_snapshot_sha256) && r.status === 'ready')
      .map((r) => ({ ...r }))),
    getLiveExtractions: jest.fn(async (shas, promptVersion, model) => [...state.extractions.values()]
      .filter((e) => shas.includes(e.content_sha256) && e.prompt_version === promptVersion && e.model === model && e.status !== 'failed')),
    getCoverageSegments: jest.fn(async (ids) => state.segments
      .filter((s) => ids.includes(s.extraction_id))
      .sort((a, b) => a.seq - b.seq)),
    getCoveragePages: jest.fn(async (ids) => [...state.pageTexts.values()]
      .filter((t) => ids.includes(t.extraction_id))
      .map((t) => ({
        extraction_id: t.extraction_id,
        page_number: state.pages.find((p) => p.id === t.page_id).page_number,
        page_type: t.page_type || null,
      }))),
  };
}

module.exports = createFakeCoverage;

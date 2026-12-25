const llm = require('../llm');
const openrouter = require('../llm/openrouterProvider');
const logger = require('../../utils/logger');

const ATTEMPTS = 2;

const pdfPart = (buffer) => ({ type: 'file', file: { filename: 'book.pdf', file_data: `data:application/pdf;base64,${buffer.toString('base64')}` } });
const textPart = (text) => ({ type: 'text', text });

/** One model call for chat; its usage is pushed to `usages` when one is given. */
async function call(label, request, usages) {
  const result = await llm.withRetry(() => openrouter.complete(request), { label, attempts: ATTEMPTS });
  logger.info(`llm ${label}`, result.usage);
  usages?.push(result.usage);
  return result;
}

module.exports = { call, pdfPart, textPart };

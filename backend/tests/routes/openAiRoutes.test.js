jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => require('../helpers/fakeSupabase')());
jest.mock('../../src/services/llm', () => ({ extractBlocks: jest.fn(), synthesize: jest.fn() }));

const express = require('express');
const request = require('supertest');
const llm = require('../../src/services/llm');

const app = express();
app.use(express.json());
app.use('/api', require('../../src/routes'));

// The first two once called a paid model for anyone, signed in or not
describe('AI routes without sign-in', () => {
  it.each([
    ['/api/image-to-text', { image: 'data:image/png;base64,AAAA' }],
    ['/api/text-to-audio', { text: 'hello' }],
  ])('%s does not exist and calls no model', async (path, body) => {
    const res = await request(app).post(path).send(body);

    expect(res.status).toBe(404);
    expect(llm.extractBlocks).not.toHaveBeenCalled();
    expect(llm.synthesize).not.toHaveBeenCalled();
  });

  it.each(['/api/pages/text', '/api/pages/audio', '/api/chat/message'])(
    '%s refuses a request with no token',
    async (path) => {
      expect((await request(app).post(path).send({})).status).toBe(401);
    },
  );

  it('answers the health check the frontend uses', async () => {
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});

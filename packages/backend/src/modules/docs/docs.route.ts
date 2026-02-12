import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { successResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { DocsService } from './docs.service.js';

export const docsRoute = new Hono<AppContext>();
const docsService = DocsService.getInstance();

// ═══════════════════════════════════════════
//  API Documentation
// ═══════════════════════════════════════════

// GET /api/docs — Documentation index
docsRoute.get('/', async (c) => {
  const index = docsService.getIndex();
  return successResponse(c, index);
});

// GET /api/docs/:section — Documentation for a specific section
docsRoute.get('/:section', async (c) => {
  const sectionName = c.req.param('section');
  const section = docsService.getSection(sectionName);

  if (!section) {
    throw new AppError(
      `Documentation section '${sectionName}' not found. Available sections: ${docsService.getSectionNames().join(', ')}`,
      404,
      ERROR_CODES.NOT_FOUND,
    );
  }

  return successResponse(c, section);
});

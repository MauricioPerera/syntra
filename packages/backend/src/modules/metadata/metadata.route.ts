import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse } from '../../lib/response.js';
import { MetadataService } from './metadata.service.js';

export const metadataRoute = new Hono<AppContext>();
const metadataService = MetadataService.getInstance();

// ═══════════════════════════════════════════
//  System Metadata
// ═══════════════════════════════════════════

// GET /api/metadata — System metadata (admin)
metadataRoute.get('/', verifyAdmin, async (c) => {
  const metadata = await metadataService.getSystemMetadata();
  return successResponse(c, metadata);
});

// GET /api/metadata/modules — List enabled modules with status (admin)
metadataRoute.get('/modules', verifyAdmin, async (c) => {
  const modules = metadataService.getModules();
  return successResponse(c, modules);
});

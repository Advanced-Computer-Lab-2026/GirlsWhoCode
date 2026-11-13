
import express from 'express';
import helmet from 'helmet';

import {
  createCourseOfferingsRouter,
} from './routes/courseOfferingsRoutes.js';

import {
  CourseOfferingError,
  createCourseOfferingsService,
} from './services/courseOfferingsService.js';

import courseFilterOptionsRouter from './routes/courseFilterOptions.js';

export function createApp({
  service = createCourseOfferingsService(),
  protections,
  readProtections,
} = {}) {
  const app = express();

  app.use(helmet());
  app.use(express.json());

  // Health check
  app.get('/api/health', (_req, res) =>
    res.json({
      data: {
        service: 'acl-api',
        status: 'ok',
      },
    })
  );

  // Course offerings
  app.use(
    '/api/course-offerings',
    createCourseOfferingsRouter({
      service,
      protections,
      readProtections,
    })
  );

  // Course filter options
  app.use(
    '/api/course-filter-options',
    courseFilterOptionsRouter
  );

  // Error handler must be last
  app.use((error, _req, res, _next) => {
    if (error instanceof CourseOfferingError) {
      return res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details
            ? { details: error.details }
            : {}),
        },
      });
    }

    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Body must be valid JSON.',
        },
      });
    }

    if (error.type === 'entity.too.large') {
      return res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body is too large.',
        },
      });
    }

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.',
      },
    });
  });

  return app;
}

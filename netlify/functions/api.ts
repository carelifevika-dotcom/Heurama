import express from 'express';
import serverless from 'serverless-http';
import { createLifeVikaApp } from '../../server/app';

const app = createLifeVikaApp();
const netlifyAdapter = express();

netlifyAdapter.use((req, _res, next) => {
  const [rawPath, rawQuery] = (req.url || '/').split('?');
  let cleanPath = rawPath || '/';
  if (cleanPath.startsWith('/.netlify/functions/api')) {
    cleanPath = cleanPath.slice('/.netlify/functions/api'.length) || '/';
  }
  if (!cleanPath.startsWith('/api/') && cleanPath !== '/api') {
    cleanPath = `/api${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
  }
  req.url = rawQuery ? `${cleanPath}?${rawQuery}` : cleanPath;
  next();
});

netlifyAdapter.use(app);

export const handler = serverless(netlifyAdapter);

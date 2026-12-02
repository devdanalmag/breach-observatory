import express from 'express';
import path from 'node:path';
import { createApiRouter } from './apiRouter.js';

const PORT = Number(process.env.PORT || 4173);
const app = express();
const distDir = path.resolve(process.cwd(), 'dist');

app.use(express.json());
app.use('/api', createApiRouter());
app.use(express.static(distDir));

app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Chronicle Breach Observatory running on http://localhost:${PORT}`);
});

import { Router } from 'express';
import { metrics } from '@app/observability';
import { users } from '@app/shared';

const router = Router();

router.get('/api/users', (_req, res) => {
  metrics.increment('API_USERS_FETCHED', 1, { source: 'rest' });
  res.json({ users });
});

export default router;

import { Router } from 'express';
import healthRoutes from './health.routes';
import usersRoutes from './users.routes';
import ordersRoutes from './orders.routes';

const router = Router();

router.use(healthRoutes);
router.use(usersRoutes);
router.use(ordersRoutes);

export default router;

import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import usersRoutes from './users.routes.js';
import analysisRoutes from './analysis.routes.js';
import familyRoutes from './family.routes.js';
import paymentsRoutes from './payments.routes.js';
import evidenceRoutes from './evidence.routes.js';
import incidentsRoutes from './incidents.routes.js';
import cyberCellRoutes from './cyberCell.routes.js';
import mlRoutes from './ml.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/analysis', analysisRoutes);
router.use('/family', familyRoutes);
router.use('/payments', paymentsRoutes);
router.use('/evidence', evidenceRoutes);
router.use('/incidents', incidentsRoutes);
router.use('/cyber-cell', cyberCellRoutes);
router.use('/ml', mlRoutes);

export default router;

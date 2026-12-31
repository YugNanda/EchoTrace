import { Router } from 'express';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../middleware/errorHandler.js';
import { newId, nowIso } from '../utils/crypto.js';
import { checkMlServiceHealth } from '../services/mlAdapter.js';

const router = Router();

const evalSchema = z.object({
  modelName: z.string().min(2).max(100),
  modelVersion: z.string().min(1).max(40),
  architecture: z.string().max(120).optional(),
  datasetName: z.string().min(2).max(120),
  sampleCount: z.number().int().positive().optional(),
  accuracy: z.number().min(0).max(1).optional(),
  precisionScore: z.number().min(0).max(1).optional(),
  recallScore: z.number().min(0).max(1).optional(),
  f1Score: z.number().min(0).max(1).optional(),
  eer: z.number().min(0).max(1).optional(),
  rocAuc: z.number().min(0).max(1).optional(),
  avgLatencyMs: z.number().nonnegative().optional(),
  falsePositiveRate: z.number().min(0).max(1).optional(),
  falseNegativeRate: z.number().min(0).max(1).optional(),
  confusionMatrix: z
    .object({
      tp: z.number().int().nonnegative(),
      tn: z.number().int().nonnegative(),
      fp: z.number().int().nonnegative(),
      fn: z.number().int().nonnegative(),
    })
    .optional(),
  notes: z.string().max(1000).optional(),
  isProductionActive: z.boolean().optional().default(false),
});

function serializeEval(row) {
  return {
    id: row.id,
    modelName: row.model_name,
    modelVersion: row.model_version,
    architecture: row.architecture,
    datasetName: row.dataset_name,
    sampleCount: row.sample_count,
    accuracy: row.accuracy,
    precisionScore: row.precision_score,
    recallScore: row.recall_score,
    f1Score: row.f1_score,
    eer: row.eer,
    rocAuc: row.roc_auc,
    avgLatencyMs: row.avg_latency_ms,
    falsePositiveRate: row.false_positive_rate,
    falseNegativeRate: row.false_negative_rate,
    confusionMatrix: parseJsonSafe(row.confusion_matrix, null),
    notes: row.notes,
    isProductionActive: Boolean(row.is_production_active),
    submittedBy: row.submitted_by,
    evaluatedAt: row.evaluated_at,
  };
}

/**
 * Public-facing ML service status & integration contract summary
 */
router.get('/status', async (_req, res) => {
  const health = await checkMlServiceHealth();
  res.json({
    success: true,
    data: {
      ...health,
      expectedEndpoints: {
        health: 'GET ${ML_SERVICE_URL}/health',
        predictVoice: 'POST ${ML_SERVICE_URL}/predict/voice',
        predictChunk: 'POST ${ML_SERVICE_URL}/predict/chunk',
        asyncCallback: 'POST /api/v1/analysis/ml-webhook (header: X-ML-Webhook-Secret)',
      },
    },
  });
});

/**
 * List all logged AI/ML model evaluation runs (Phase 3 -> Phase 4 Dashboard)
 */
router.get('/evaluations', authenticate, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM ml_model_evaluations ORDER BY is_production_active DESC, evaluated_at DESC')
    .all();
  res.json({ success: true, data: rows.map(serializeEval) });
});

/**
 * Submit a new AI/ML model evaluation run (accuracy, F1, EER, ROC-AUC, latency, confusion matrix)
 */
router.post('/evaluations', authenticate, validate(evalSchema), (req, res) => {
  const db = getDb();
  const b = req.body;
  const id = newId('mlev');
  const now = nowIso();

  if (b.isProductionActive) {
    db.exec('UPDATE ml_model_evaluations SET is_production_active = 0');
  }

  db.prepare(
    `INSERT INTO ml_model_evaluations
      (id, model_name, model_version, architecture, dataset_name, sample_count,
       accuracy, precision_score, recall_score, f1_score, eer, roc_auc,
       avg_latency_ms, false_positive_rate, false_negative_rate,
       confusion_matrix, notes, is_production_active, submitted_by, evaluated_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    b.modelName,
    b.modelVersion,
    b.architecture || null,
    b.datasetName,
    b.sampleCount ?? null,
    b.accuracy ?? null,
    b.precisionScore ?? null,
    b.recallScore ?? null,
    b.f1Score ?? null,
    b.eer ?? null,
    b.rocAuc ?? null,
    b.avgLatencyMs ?? null,
    b.falsePositiveRate ?? null,
    b.falseNegativeRate ?? null,
    b.confusionMatrix ? JSON.stringify(b.confusionMatrix) : null,
    b.notes || null,
    b.isProductionActive ? 1 : 0,
    req.user.email,
    now,
    now
  );

  const row = db.prepare('SELECT * FROM ml_model_evaluations WHERE id = ?').get(id);
  res.status(201).json({ success: true, data: serializeEval(row) });
});

router.patch(
  '/evaluations/:id/activate',
  authenticate,
  requireRole('ADMIN', 'CYBER_CELL_OFFICER'),
  (req, res) => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM ml_model_evaluations WHERE id = ?').get(req.params.id);
    if (!row) throw new ApiError(404, 'Model evaluation not found', 'NOT_FOUND');

    db.exec('UPDATE ml_model_evaluations SET is_production_active = 0');
    db.prepare('UPDATE ml_model_evaluations SET is_production_active = 1 WHERE id = ?').run(row.id);

    const updated = db.prepare('SELECT * FROM ml_model_evaluations WHERE id = ?').get(row.id);
    res.json({ success: true, data: serializeEval(updated) });
  }
);

export default router;

const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/auth');
const JobDescription = require('../models/JobDescription');
const QuestionSet = require('../models/QuestionSet');
const { generateQuestions } = require('../services/llmService');
const { cleanString, isObjectId } = require('../utils/validate');

const COMPANY_MAX = 100;
const JD_MAX = 15000;
const COUNT_MAX = 15;
const DEFAULT_COUNTS = { aptitude: 5, technical: 7, hr: 3 };

const generateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => req.userId,
  message: { error: 'Too many generation requests, try again later' }
});

// Returns validated counts, or null if anything is out of range.
function parseCounts(input) {
  if (input === undefined) return { ...DEFAULT_COUNTS };
  if (!input || typeof input !== 'object') return null;

  const counts = {};
  for (const [key, fallback] of Object.entries(DEFAULT_COUNTS)) {
    const value = input[key] ?? fallback;
    if (!Number.isInteger(value) || value < 0 || value > COUNT_MAX) return null;
    counts[key] = value;
  }
  return Object.values(counts).some((n) => n > 0) ? counts : null;
}

router.use(auth);

router.post('/', async (req, res) => {
  try {
    const companyName = cleanString(req.body.companyName, COMPANY_MAX);
    const rawText = cleanString(req.body.rawText, JD_MAX);
    if (!companyName || !rawText) {
      return res.status(400).json({
        error: `Company (max ${COMPANY_MAX} characters) and job description (max ${JD_MAX}) are required`
      });
    }
    const jd = await JobDescription.create({ userId: req.userId, companyName, rawText });
    res.status(201).json(jd);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save JD' });
  }
});

router.get('/', async (req, res) => {
  try {
    const jds = await JobDescription.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(jds);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch JDs' });
  }
});

router.post('/:id/generate', generateLimiter, async (req, res) => {
  try {
    const counts = parseCounts(req.body.counts);
    if (!counts) {
      return res.status(400).json({ error: `Question counts must be whole numbers from 0 to ${COUNT_MAX}` });
    }
    if (!isObjectId(req.params.id)) return res.status(404).json({ error: 'JD not found' });

    const jd = await JobDescription.findOne({ _id: req.params.id, userId: req.userId });
    if (!jd) return res.status(404).json({ error: 'JD not found' });

    // Cap old records saved before the length limits existed.
    const questions = await generateQuestions({
      companyName: jd.companyName.slice(0, COMPANY_MAX),
      jdText: jd.rawText.slice(0, JD_MAX),
      counts
    });

    const questionSet = await QuestionSet.create({ jdId: jd._id, userId: req.userId, questions });
    res.status(201).json(questionSet);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Question generation failed. Please try again.' });
  }
});

module.exports = router;

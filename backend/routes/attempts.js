const router = require('express').Router();
const auth = require('../middleware/auth');
const Attempt = require('../models/Attempt');
const QuestionSet = require('../models/QuestionSet');
const { isObjectId } = require('../utils/validate');

const NOTES_MAX = 2000;

router.use(auth);

const findOwnSet = (id, userId) => (isObjectId(id) ? QuestionSet.findOne({ _id: id, userId }) : null);

router.get('/:questionSetId', async (req, res) => {
  try {
    const set = await findOwnSet(req.params.questionSetId, req.userId);
    if (!set) return res.status(404).json({ error: 'Question set not found' });

    const attempts = await Attempt.find({ questionSetId: set._id, userId: req.userId });
    res.json(attempts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch attempts' });
  }
});

router.patch('/:questionSetId/:questionIndex', async (req, res) => {
  try {
    const { questionSetId, questionIndex } = req.params;
    const { status, notes } = req.body;

    if (!['answered', 'skipped', 'flagged'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    if (notes !== undefined && (typeof notes !== 'string' || notes.length > NOTES_MAX)) {
      return res.status(400).json({ error: `notes must be text up to ${NOTES_MAX} characters` });
    }

    const set = await findOwnSet(questionSetId, req.userId);
    if (!set) return res.status(404).json({ error: 'Question set not found' });

    const index = Number(questionIndex);
    if (!/^\d+$/.test(questionIndex) || index >= set.questions.length) {
      return res.status(400).json({ error: 'Invalid question index' });
    }

    const update = { status };
    if (notes !== undefined) update.notes = notes;

    const attempt = await Attempt.findOneAndUpdate(
      { questionSetId: set._id, userId: req.userId, questionIndex: index },
      { $set: update },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    res.json(attempt);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update attempt' });
  }
});

module.exports = router;

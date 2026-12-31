require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const JobDescription = require('../models/JobDescription');
const QuestionSet = require('../models/QuestionSet');
const Attempt = require('../models/Attempt');

const EMAIL = 'demo@interviewprep.dev';

async function seed() {
  const password = process.env.SEED_PASSWORD;
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');
  if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters) in .env');

  await mongoose.connect(process.env.MONGO_URI);

  const user = (await User.findOne({ email: EMAIL })) || new User({ name: 'Demo User', email: EMAIL });
  user.password = password;
  await user.save();

  // Reset only the demo user's data, so the script can be re-run.
  await Promise.all([JobDescription, QuestionSet, Attempt].map((M) => M.deleteMany({ userId: user._id })));

  const jd = await JobDescription.create({
    userId: user._id,
    companyName: 'Demo Startup',
    rawText: 'Junior full-stack developer. React, Node.js, Express, MongoDB.'
  });
  const set = await QuestionSet.create({
    userId: user._id,
    jdId: jd._id,
    questions: [
      { category: 'aptitude', difficulty: 'easy', text: 'A task takes 6 people 10 days. How long for 15 people?' },
      { category: 'technical', difficulty: 'medium', text: 'How does the Node.js event loop handle I/O?' },
      { category: 'technical', difficulty: 'medium', text: 'When would you add an index in MongoDB, and what does it cost?' },
      { category: 'hr', difficulty: 'easy', text: 'Tell me about a bug that took you a long time to fix.' }
    ]
  });
  await Attempt.create({ userId: user._id, questionSetId: set._id, questionIndex: 0, status: 'answered' });

  console.log(`Seeded ${EMAIL}`);
}

seed()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

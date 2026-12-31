import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api';

const TAG_LABEL = { aptitude: 'APT', technical: 'TECH', hr: 'HR' };
const DIFFICULTY_BAR = { easy: '▁', medium: '▃', hard: '▅' };

export default function QuestionSetView() {
  const { id } = useParams();
  const [set, setSet] = useState(null);
  const [attempts, setAttempts] = useState({}); // { questionIndex: status }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState({}); // { questionIndex: true }

  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([api.get(`/api/questionsets/${id}`), api.get(`/api/attempts/${id}`)])
      .then(([setRes, attemptRes]) => {
        setSet(setRes.data);
        setAttempts(Object.fromEntries(attemptRes.data.map((a) => [a.questionIndex, a.status])));
      })
      .catch(() => setError('Could not load this question set.'))
      .finally(() => setLoading(false));
  }, [id]);

  const markStatus = async (index, status) => {
    const previous = attempts[index];
    setSaveError('');
    setSaving((prev) => ({ ...prev, [index]: true }));
    // optimistic update
    setAttempts((prev) => ({ ...prev, [index]: status }));
    try {
      await api.patch(`/api/attempts/${id}/${index}`, { status });
    } catch {
      // revert on failure
      setAttempts((prev) => ({ ...prev, [index]: previous }));
      setSaveError('Could not save. Please try again.');
    } finally {
      setSaving((prev) => ({ ...prev, [index]: false }));
    }
  };

  if (loading) return <div className="log-line">$ loading question set...</div>;
  if (error) return <div className="error-msg">{error}</div>;
  if (!set) return null;

  return (
    <div className="panel">
      <div className="panel-title">generated questions</div>
      {saveError && <div className="error-msg">{saveError}</div>}
      {set.questions.map((q, idx) => {
        const status = attempts[idx];
        return (
          <div className="question-line" key={idx}>
            <span className={`tag tag-${q.category}`}>
              [{TAG_LABEL[q.category]}]
              <span className="difficulty-bar">{DIFFICULTY_BAR[q.difficulty]}</span>
            </span>
            <span className={`question-text ${status === 'answered' ? 'answered' : ''}`}>{q.text}</span>
            <span className="status-btns">
              <button
                className={status === 'answered' ? 'active-answered' : ''}
                disabled={saving[idx]}
                onClick={() => markStatus(idx, 'answered')}
              >
                done
              </button>
              <button
                className={status === 'flagged' ? 'active-flagged' : ''}
                disabled={saving[idx]}
                onClick={() => markStatus(idx, 'flagged')}
              >
                flag
              </button>
              <button
                className={status === 'skipped' ? 'active-skipped' : ''}
                disabled={saving[idx]}
                onClick={() => markStatus(idx, 'skipped')}
              >
                skip
              </button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

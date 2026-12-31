import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';

export default function Dashboard() {
  const [companyName, setCompanyName] = useState('');
  const [rawText, setRawText] = useState('');
  const [jds, setJds] = useState([]);
  const [progress, setProgress] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const loadData = async () => {
    setLoadError('');
    try {
      const [jdRes, dashRes] = await Promise.all([api.get('/api/jd'), api.get('/api/dashboard')]);
      setJds(jdRes.data);
      setProgress(dashRes.data);
    } catch {
      setLoadError('Could not load your sessions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const generate = async (jdId) => {
    const { data: questionSet } = await api.post(`/api/jd/${jdId}/generate`);
    navigate(`/sets/${questionSet._id}`);
  };

  const runGeneration = async (action) => {
    setError('');
    setSubmitting(true);
    try {
      await action();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate questions. Please try again.');
      await loadData(); // a saved JD now shows up with its own generate button
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runGeneration(async () => {
      const { data: jd } = await api.post('/api/jd', { companyName, rawText });
      // Saved, so clear the form to avoid saving it twice on retry.
      setCompanyName('');
      setRawText('');
      await generate(jd._id);
    });
  };

  const pendingJds = jds.filter((jd) => !progress.some((p) => p.jdId === jd._id));

  return (
    <div>
      <div className="panel">
        <div className="panel-title">new job description</div>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>company</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              maxLength={100}
              placeholder="e.g. TCS, Infosys, a startup name"
              required
            />
          </div>
          <div className="field">
            <label>job description text</label>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              maxLength={15000}
              placeholder="paste the full JD here..."
              required
            />
          </div>
          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'generating questions...' : 'generate questions'}
          </button>
          {error && <div className="error-msg">{error}</div>}
        </form>
      </div>

      {pendingJds.length > 0 && !loading && !loadError && (
        <div className="panel">
          <div className="panel-title">saved, not generated yet</div>
          {pendingJds.map((jd) => (
            <div className="jd-row" key={jd._id}>
              <div className="jd-company">{jd.companyName}</div>
              <button className="btn" disabled={submitting} onClick={() => runGeneration(() => generate(jd._id))}>
                generate
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="panel-title">your prep sessions</div>
        {loading && <div className="log-line">$ loading (the server can take up to a minute to wake)...</div>}
        {loadError && (
          <div className="error-msg">
            {loadError} <button className="btn" onClick={loadData}>retry</button>
          </div>
        )}
        {!loading && !loadError && progress.length === 0 && <div className="empty-state">no sessions yet. paste a JD above to generate one.</div>}
        {progress.map((p) => (
          <div className="jd-row" key={p.questionSetId}>
            <div>
              <div className="jd-company">{p.companyName}</div>
              <div className="jd-meta">{p.progressPercent}% answered</div>
              <div className="jd-meta">
                {Object.entries(p.categoryTotals)
                  .map(([category, c]) => `${category} ${c.answered}/${c.total}`)
                  .join(' · ')}
              </div>
              <div className="progress-track" style={{ width: 160 }}>
                <div className="progress-fill" style={{ width: `${p.progressPercent}%` }} />
              </div>
            </div>
            <Link className="btn" to={`/sets/${p.questionSetId}`}>open</Link>
          </div>
        ))}
      </div>
    </div>
  );
}

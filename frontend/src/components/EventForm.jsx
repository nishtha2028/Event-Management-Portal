import { useEffect, useState } from 'react';
import api, { errorMessage, timezone } from '../api';

const MAX_FILES = 5;
const MAX_MB = 5;

export default function EventForm({ onCreated, onCancel }) {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ title: '', description: '', categoryId: '', publishAt: '' });
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/categories', { params: { flat: true } }).then((res) => setCategories(res.data.data));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const pickFiles = (e) => {
    const picked = Array.from(e.target.files);
    if (picked.length > MAX_FILES) return setError(`Select at most ${MAX_FILES} photos`);
    if (picked.some((f) => !f.type.startsWith('image/'))) return setError('Only image files are allowed');
    if (picked.some((f) => f.size > MAX_MB * 1024 * 1024)) return setError(`Each photo must be under ${MAX_MB} MB`);
    setError('');
    return setFiles(picked);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (files.length === 0) return setError('Upload at least one photo');
    setError('');
    setBusy(true);
    const body = new FormData();
    Object.entries({ ...form, timezone }).forEach(([k, v]) => body.append(k, v));
    files.forEach((f) => body.append('photos', f));
    try {
      await api.post('/events', body);
      return onCreated();
    } catch (err) {
      setError(errorMessage(err));
      return setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="form">
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <label>
        Title
        <input value={form.title} onChange={set('title')} minLength={3} maxLength={200} required />
      </label>
      <label>
        Description
        <textarea value={form.description} onChange={set('description')} rows={4} minLength={10} maxLength={5000} required />
      </label>
      <label>
        Category
        <select value={form.categoryId} onChange={set('categoryId')} required>
          <option value="">Select a category…</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
        </select>
      </label>
      <label>
        Publish date &amp; time
        <input type="datetime-local" value={form.publishAt} onChange={set('publishAt')} required />
        <span className="muted small">Your time zone: {timezone}. The event stays hidden until this moment.</span>
      </label>
      <label>
        Photos (1–{MAX_FILES}, images up to {MAX_MB} MB)
        <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple onChange={pickFiles} />
      </label>
      {files.length > 0 && (
        <div className="thumbs">
          {files.map((f) => <img key={f.name + f.size} src={URL.createObjectURL(f)} alt={f.name} />)}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Create event'}</button>
      </div>
    </form>
  );
}

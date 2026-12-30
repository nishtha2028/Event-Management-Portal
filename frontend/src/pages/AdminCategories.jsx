import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../api';

/** Inline "add" box shown under a node (or at the top level when parentId is null). */
function AddCategory({ parentId, onAdded, onCancel, placeholder }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/categories', { name, parentId });
      setName('');
      onAdded();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="inline-add" onSubmit={submit}>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} minLength={2} maxLength={100} required autoFocus={Boolean(onCancel)} />
      <button className="btn btn-primary" disabled={busy}>Add</button>
      {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      {error && <span className="field-error">{error}</span>}
    </form>
  );
}

function Node({ node, onChanged }) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(true);
  const hasChildren = node.children.length > 0;

  return (
    <li>
      <div className="tree-row">
        <button className="tree-toggle" onClick={() => setOpen(!open)} disabled={!hasChildren} aria-label={open ? 'Collapse' : 'Expand'}>
          {hasChildren ? (open ? '▾' : '▸') : '•'}
        </button>
        <span className="tree-name">{node.name}</span>
        {hasChildren && <span className="muted small">({node.children.length})</span>}
        <button className="btn btn-ghost small-btn" onClick={() => setAdding(true)}>+ Sub-category</button>
      </div>
      {adding && (
        <div className="tree-add">
          <AddCategory parentId={node.id} placeholder={`New category inside “${node.name}”`} onCancel={() => setAdding(false)} onAdded={() => { setAdding(false); setOpen(true); onChanged(); }} />
        </div>
      )}
      {hasChildren && open && (
        <ul className="tree">
          {node.children.map((c) => <Node key={c.id} node={c} onChanged={onChanged} />)}
        </ul>
      )}
    </li>
  );
}

export default function AdminCategories() {
  const [tree, setTree] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/categories');
      setTree(res.data.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Categories</h2>
          <p className="muted">Nested structure: add a category at the top level or inside any existing one.</p>
        </div>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card pad">
        <h4>Add top-level category</h4>
        <AddCategory parentId={null} placeholder="e.g. Conferences" onAdded={load} />
      </div>

      <div className="card pad">
        {loading ? (
          <div className="muted">Loading…</div>
        ) : tree.length === 0 ? (
          <div className="empty">No categories yet.</div>
        ) : (
          <ul className="tree root">
            {tree.map((n) => <Node key={n.id} node={n} onChanged={load} />)}
          </ul>
        )}
      </div>
    </>
  );
}

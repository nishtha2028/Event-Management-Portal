import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../api';
import Modal from '../components/Modal';
import Pagination from '../components/Pagination';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'not_published', label: 'Not published (waiting)' },
  { value: 'deleted', label: 'Deleted (trash)' },
];

const STATUS_LABEL = { published: 'Published', not_published: 'Waiting for publish time', deleted: 'Deleted' };

export default function AdminEvents() {
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [target, setTarget] = useState(null); // event pending deletion
  const [deleteType, setDeleteType] = useState('temporary');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/events', { params: { status, page, limit: 10 } });
      setEvents(res.data.data);
      setPagination(res.data.pagination);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => { load(); }, [load]);

  const changeFilter = (value) => { setStatus(value); setPage(1); };

  const openDelete = (ev) => { setTarget(ev); setDeleteType('temporary'); setFlash(''); };

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await api.delete(`/admin/events/${target.id}`, { params: { type: deleteType } });
      setFlash(deleteType === 'permanent' ? 'Event permanently deleted.' : 'Event moved to trash. You can restore it from the Deleted filter.');
      setTarget(null);
      await load();
    } catch (err) {
      setError(errorMessage(err));
      setTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const restore = async (ev) => {
    try {
      await api.post(`/admin/events/${ev.id}/restore`);
      setFlash('Event restored.');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Manage events</h2>
          <p className="muted">Every event with its author and media. Times are in your local time zone.</p>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.value} role="tab" aria-selected={status === f.value} className={status === f.value ? 'tab active' : 'tab'} onClick={() => changeFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>

      {flash && <div className="alert alert-ok" role="status">{flash}</div>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="card table-wrap">
        {loading ? (
          <div className="center muted">Loading…</div>
        ) : events.length === 0 ? (
          <div className="empty">No events match this filter.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Event</th><th>Created by</th><th>Category</th><th>Publish time</th><th>Media</th><th>Status</th><th />
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="cell-title">
                    <strong>{ev.title}</strong>
                    <div className="muted small clamp">{ev.description}</div>
                  </td>
                  <td>
                    {ev.author ? (
                      <>
                        <div>{ev.author.name}</div>
                        <div className="muted small">@{ev.author.username}</div>
                        <div className="muted small">{ev.author.email}</div>
                      </>
                    ) : '—'}
                  </td>
                  <td>{ev.category?.path}</td>
                  <td title={ev.publishAt}>{ev.publishAtDisplay}</td>
                  <td>
                    <div className="thumbs small-thumbs">
                      {ev.media.map((m) => (
                        <a key={m.id} href={m.url} target="_blank" rel="noreferrer" title={`${m.originalName} (${Math.round(m.size / 1024)} KB)`}>
                          <img src={m.url} alt={m.originalName} loading="lazy" />
                        </a>
                      ))}
                    </div>
                  </td>
                  <td><span className={`status ${ev.status}`}>{STATUS_LABEL[ev.status]}</span></td>
                  <td className="actions">
                    {ev.status === 'deleted' ? (
                      <>
                        <button className="btn btn-ghost" onClick={() => restore(ev)}>Restore</button>
                        <button className="btn btn-danger-ghost" onClick={() => { openDelete(ev); setDeleteType('permanent'); }}>Delete forever</button>
                      </>
                    ) : (
                      <button className="btn btn-danger-ghost" onClick={() => openDelete(ev)}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pagination pagination={pagination} onPage={setPage} />

      {target && (
        <Modal
          title="Delete event"
          onClose={() => setTarget(null)}
          footer={(
            <>
              <button className="btn btn-ghost" onClick={() => setTarget(null)}>Cancel</button>
              <button className="btn btn-danger" disabled={busy} onClick={confirmDelete}>
                {deleteType === 'permanent' ? 'Delete permanently' : 'Move to trash'}
              </button>
            </>
          )}
        >
          <p>How do you want to delete “<strong>{target.title}</strong>”?</p>
          <label className="radio">
            <input type="radio" name="dtype" checked={deleteType === 'temporary'} onChange={() => setDeleteType('temporary')} disabled={target.status === 'deleted'} />
            <span><strong>Temporary</strong><small>Hidden from everyone, but can be restored later.</small></span>
          </label>
          <label className="radio">
            <input type="radio" name="dtype" checked={deleteType === 'permanent'} onChange={() => setDeleteType('permanent')} />
            <span><strong>Permanent</strong><small>Removes the event and its photos for good. This cannot be undone.</small></span>
          </label>
          {deleteType === 'permanent' && <div className="alert alert-error">This action is irreversible.</div>}
        </Modal>
      )}
    </>
  );
}

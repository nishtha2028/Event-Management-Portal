import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import EventForm from '../components/EventForm';
import Pagination from '../components/Pagination';

export default function Events() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [flash, setFlash] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/events', { params: { page, limit: 9 } });
      setEvents(res.data.data);
      setPagination(res.data.pagination);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const onCreated = () => {
    setCreating(false);
    setFlash('Event created. It will appear in this list once its publish time arrives.');
    load();
  };

  const confirmDelete = async () => {
    try {
      await api.delete(`/events/${toDelete.id}`);
      setToDelete(null);
      setFlash('Event deleted.');
      load();
    } catch (err) {
      setError(errorMessage(err));
      setToDelete(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Events</h2>
          <p className="muted">Published events, shown in your local time.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setFlash(''); setCreating(true); }}>+ New event</button>
      </div>

      {flash && <div className="alert alert-ok" role="status">{flash}</div>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {loading ? (
        <div className="center muted">Loading…</div>
      ) : events.length === 0 ? (
        <div className="card empty">No published events yet.</div>
      ) : (
        <div className="grid">
          {events.map((ev) => (
            <article className="card event" key={ev.id}>
              {ev.media[0] && <img className="cover" src={ev.media[0].url} alt={ev.title} loading="lazy" />}
              {ev.media.length > 1 && (
                <div className="thumbs small-thumbs">
                  {ev.media.slice(1).map((m) => <img key={m.id} src={m.url} alt="" loading="lazy" />)}
                </div>
              )}
              <div className="event-body">
                <span className="chip">{ev.category?.path}</span>
                <h3>{ev.title}</h3>
                <p className="desc">{ev.description}</p>
                <div className="meta">
                  <span title={ev.publishAt}>🕒 {ev.publishAtDisplay}</span>
                  <span>by {ev.author?.name}</span>
                </div>
              </div>
              {(user.role === 'admin' || ev.author?.id === user.id) && (
                <button className="btn btn-danger-ghost" onClick={() => setToDelete(ev)}>Delete</button>
              )}
            </article>
          ))}
        </div>
      )}
      <Pagination pagination={pagination} onPage={setPage} />

      {creating && (
        <Modal title="New event" onClose={() => setCreating(false)}>
          <EventForm onCreated={onCreated} onCancel={() => setCreating(false)} />
        </Modal>
      )}

      {toDelete && (
        <Modal
          title="Delete event?"
          onClose={() => setToDelete(null)}
          footer={(
            <>
              <button className="btn btn-ghost" onClick={() => setToDelete(null)}>Cancel</button>
              <button className="btn btn-danger" onClick={confirmDelete}>Delete</button>
            </>
          )}
        >
          <p>“{toDelete.title}” will be removed from the list. An admin can still restore it.</p>
        </Modal>
      )}
    </>
  );
}

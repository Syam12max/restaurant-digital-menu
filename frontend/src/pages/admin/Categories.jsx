import { useEffect, useState } from 'react';
import api from '../../services/api';
import LoadingState from '../../components/LoadingState';
import EmptyState from '../../components/EmptyState';

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [displayOrder, setDisplayOrder] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const response = await api.get('/categories');
      setCategories(response.data.data.categories);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load categories.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    api.get('/categories')
      .then((response) => {
        if (active) setCategories(response.data.data.categories);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load categories.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  function edit(category) {
    setEditingId(category._id);
    setName(category.name);
    setDisplayOrder(category.displayOrder || 0);
  }

  function reset() {
    setEditingId(null);
    setName('');
    setDisplayOrder(0);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      if (editingId) await api.put(`/categories/${editingId}`, { name, displayOrder: Number(displayOrder) });
      else await api.post('/categories', { name, displayOrder: Number(displayOrder) });
      reset();
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save category.');
    }
  }

  async function remove(category) {
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    try {
      await api.delete(`/categories/${category._id}`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not delete category.');
    }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Menu structure</p><h1>Categories</h1></div></div>
      {error && <div className="error-banner">{error}</div>}
      <div className="admin-grid">
        <form className="panel form-panel" onSubmit={submit}>
          <h2>{editingId ? 'Edit category' : 'Add category'}</h2>
          <label>Category name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label>Display order<input type="number" min="0" value={displayOrder} onChange={(event) => setDisplayOrder(event.target.value)} /></label>
          <div className="form-actions">
            <button className="button button-primary" type="submit">{editingId ? 'Save changes' : 'Add category'}</button>
            {editingId && <button className="button button-ghost" type="button" onClick={reset}>Cancel</button>}
          </div>
        </form>

        <div className="panel table-panel">
          {loading ? <LoadingState /> : categories.length === 0 ? <EmptyState title="No categories" message="Add the first menu category." /> : (
            <table>
              <thead><tr><th>Name</th><th>Order</th><th>Actions</th></tr></thead>
              <tbody>{categories.map((category) => (
                <tr key={category._id}>
                  <td>{category.name}</td><td>{category.displayOrder}</td>
                  <td><div className="table-actions"><button type="button" onClick={() => edit(category)}>Edit</button><button className="danger" type="button" onClick={() => remove(category)}>Delete</button></div></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

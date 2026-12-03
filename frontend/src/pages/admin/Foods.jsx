import { useEffect, useState } from 'react';
import api from '../../services/api';
import FoodImage from '../../components/FoodImage';
import LoadingState from '../../components/LoadingState';
import EmptyState from '../../components/EmptyState';
import UploadProgress from '../../components/UploadProgress';
import { formatInr, formatInrOrDash } from '../../utils/currency';

const blankFood = { name: '', categoryId: '', price: '', description: '', imageUrl: '', isAvailable: true, foodType: '' };

export default function Foods() {
  const [foods, setFoods] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(blankFood);
  const [editingId, setEditingId] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(null);

  async function load(showLoading = false) {
    if (showLoading) setLoading(true);
    try {
      const [foodResponse, categoryResponse] = await Promise.all([api.get('/foods'), api.get('/categories')]);
      setFoods(foodResponse.data.data.foods);
      setCategories(categoryResponse.data.data.categories);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load foods.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/foods'), api.get('/categories')])
      .then(([foodResponse, categoryResponse]) => {
        if (!active) return;
        setFoods(foodResponse.data.data.foods);
        setCategories(categoryResponse.data.data.categories);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load foods.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);
  useEffect(() => () => {
    if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  function edit(food) {
    setSelectedImage(null);
    setEditingId(food._id);
    setForm({
      name: food.name,
      categoryId: food.categoryId?._id || food.categoryId,
      price: food.price,
      description: food.description || '',
      imageUrl: food.imageUrl || '',
      isAvailable: food.isAvailable,
      foodType: food.foodType || '',
    });
    setImagePreview(food.imageUrl || '');
  }

  function reset() {
    setSelectedImage(null);
    setImagePreview('');
    setEditingId(null);
    setForm(blankFood);
  }

  function chooseImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setError('');
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setUploadProgress(0);
    const uploadConfig = {
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) setUploadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
      },
    };
    try {
      const payload = new FormData();
      payload.append('name', form.name);
      payload.append('categoryId', form.categoryId);
      payload.append('price', form.price);
      payload.append('description', form.description);
      payload.append('isAvailable', String(form.isAvailable));
      if (form.foodType) payload.append('foodType', form.foodType);
      else if (editingId) payload.append('foodType', 'null');
      if (selectedImage) payload.append('image', selectedImage);
      if (editingId) await api.put(`/foods/${editingId}`, payload, uploadConfig);
      else await api.post('/foods', payload, uploadConfig);
      reset();
      await load(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save food.');
    } finally {
      setUploadProgress(null);
    }
  }

  async function remove(food) {
    if (!window.confirm(`Delete "${food.name}"?`)) return;
    try {
      await api.delete(`/foods/${food._id}`);
      await load(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not delete food.');
    }
  }

  async function toggleAvailability(food) {
    try {
      await api.patch(`/foods/${food._id}/availability`, { isAvailable: !food.isAvailable });
      await load(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update availability.');
    }
  }

  async function removeImage(food) {
    if (!window.confirm(`Remove the image for "${food.name}"?`)) return;
    try {
      await api.delete(`/foods/${food._id}/image`);
      if (editingId === food._id) {
        setSelectedImage(null);
        setImagePreview('');
        setForm({ ...form, imageUrl: '' });
      }
      await load(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not remove image.');
    }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Menu management</p><h1>Foods</h1></div></div>
      {error && <div className="error-banner">{error}</div>}
      <div className="admin-grid food-admin-grid">
        <form className="panel form-panel" onSubmit={submit}>
          <h2>{editingId ? 'Edit food' : 'Add food'}</h2>
          <label>Name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label>Category
            <select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} required>
              <option value="">Select category</option>
              {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
            </select>
          </label>
          <label>Price<input type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required /></label>
          {form.price !== '' && Number.isFinite(Number(form.price)) && <p className="field-hint">Displayed as {formatInr(form.price)}</p>}
          <label>Description<textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label>Dietary classification
            <select value={form.foodType} onChange={(event) => setForm({ ...form, foodType: event.target.value })}>
              <option value="">Not classified</option>
              <option value="VEG">Vegetarian</option>
              <option value="NON_VEG">Non-vegetarian</option>
            </select>
          </label>
          <label>Food image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>
          <p className="field-hint">JPEG, PNG, or WebP. Maximum 5 MB.</p>
          {imagePreview && <div className="image-preview"><FoodImage src={imagePreview} alt="Food preview" fallbackClassName="food-preview-fallback" /><span>{selectedImage ? 'New image preview' : 'Current image'}</span></div>}
          <label className="checkbox-label"><input type="checkbox" checked={form.isAvailable} onChange={(event) => setForm({ ...form, isAvailable: event.target.checked })} />Available</label>
          <UploadProgress progress={uploadProgress} />
          <div className="form-actions">
            <button className="button button-primary" type="submit">{editingId ? 'Save changes' : 'Add food'}</button>
            {editingId && <button className="button button-ghost" type="button" onClick={reset}>Cancel</button>}
          </div>
        </form>

      <div className="panel table-panel">
          {loading ? <LoadingState /> : foods.length === 0 ? <EmptyState title="No foods" message="Add the first menu item." /> : (
            <table>
              <thead><tr><th>Food</th><th>Category</th><th>Price</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{foods.map((food) => (
                <tr key={food._id}>
                  <td><div className="food-name-cell">{food.imageUrl && <FoodImage src={food.imageUrl} alt="" className="food-table-image" fallbackClassName="food-table-image-fallback" fallbackLabel="No image" />}<span>{food.name}</span></div></td><td>{food.categoryId?.name || '-'}</td><td>{formatInrOrDash(food.price)}</td><td>{food.foodType === 'VEG' ? 'Veg' : food.foodType === 'NON_VEG' ? 'Non-veg' : 'Not classified'}</td>
                  <td><button className={food.isAvailable ? 'status status-on' : 'status status-off'} type="button" onClick={() => toggleAvailability(food)}>{food.isAvailable ? 'Available' : 'Unavailable'}</button></td>
                  <td><div className="table-actions"><button type="button" onClick={() => edit(food)}>Edit</button>{food.imageUrl && <button className="danger" type="button" onClick={() => removeImage(food)}>Image</button>}<button className="danger" type="button" onClick={() => remove(food)}>Delete</button></div></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

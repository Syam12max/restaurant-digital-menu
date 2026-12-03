import { useEffect, useState } from 'react';
import api from '../services/api';
import FoodImage from '../components/FoodImage';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatInrOrDash } from '../utils/currency';
import { useCart } from '../context/useCart';

export default function PublicMenu() {
  const [restaurant, setRestaurant] = useState(null);
  const [categories, setCategories] = useState([]);
  const [foods, setFoods] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const cart = useCart();

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    let active = true;
    async function loadMenu() {
      setLoading(true);
      setError('');
      try {
        const params = {};
        if (selectedCategory !== 'all') params.categoryId = selectedCategory;
        if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
        const response = await api.get('/menu', { params });
        if (!active) return;
        setRestaurant(response.data.data.restaurant);
        setCategories(response.data.data.categories);
        setFoods(response.data.data.foods);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Could not load the menu.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadMenu();
    return () => { active = false; };
  }, [selectedCategory, debouncedSearch]);

  return (
    <section className="menu-page">
      <div className="menu-hero">
        <p className="eyebrow">Our menu</p>
        {restaurant?.logoUrl && (
          <FoodImage
            src={restaurant.logoUrl}
            alt={`${restaurant.name} logo`}
            className="restaurant-logo"
            fallbackClassName="restaurant-logo-placeholder"
            fallbackLabel="Restaurant logo"
          />
        )}
        <h1>{restaurant?.name || 'Restaurant menu'}</h1>
        {restaurant?.description && <p>{restaurant.description}</p>}
        <p className={restaurant?.acceptingOrders ? 'availability' : 'availability availability-off'}>
          {restaurant?.acceptingOrders ? 'Accepting online orders' : 'Online ordering is currently closed'}
        </p>
        {(restaurant?.address || restaurant?.phone || restaurant?.openingHours) && (
          <div className="restaurant-details">
            {restaurant.address && <span>{restaurant.address}</span>}
            {restaurant.phone && <span>{restaurant.phone}</span>}
            {restaurant.openingHours && <span>{restaurant.openingHours}</span>}
          </div>
        )}
      </div>

      <div className="menu-toolbar">
        <input
          type="search"
          aria-label="Search food"
          placeholder="Search the menu..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <div className="category-pills" role="group" aria-label="Food categories">
        <button type="button" aria-pressed={selectedCategory === 'all'} className={selectedCategory === 'all' ? 'active' : ''} onClick={() => setSelectedCategory('all')}>All</button>
        {categories.map((category) => (
          <button
            type="button"
            key={category._id}
            aria-pressed={selectedCategory === category._id}
            className={selectedCategory === category._id ? 'active' : ''}
            onClick={() => setSelectedCategory(category._id)}
          >
            {category.name}
          </button>
        ))}
      </div>

      {loading ? <LoadingState message="Preparing the menu..." /> :
        error ? <div className="error-banner" role="alert">{error}</div> :
        foods.length === 0 ? <EmptyState title="No dishes found" message="Try another search or category." /> :
        <div className="food-grid">
          {foods.map((food) => (
            <article className={`food-card${food.isAvailable ? '' : ' unavailable'}`} key={food._id}>
              {food.imageUrl ? <FoodImage src={food.imageUrl} alt={food.name} fallbackClassName="food-image-placeholder" /> : <div className="food-image-placeholder">DineFlow</div>}
              <div className="food-card-body">
                <div className="food-card-heading">
                  <h2>{food.name}</h2>
                  <strong>{formatInrOrDash(food.price)}</strong>
                </div>
                {food.description && <p>{food.description}</p>}
                <span className="food-type">{food.foodType === 'VEG' ? '● Vegetarian' : food.foodType === 'NON_VEG' ? '● Non-vegetarian' : 'Dietary type not classified'}</span>
                <span className={`availability${food.isAvailable ? '' : ' availability-off'}`}>
                  {food.isAvailable ? 'Available' : 'Unavailable'}
                </span>
                <button className="button button-primary add-to-cart" type="button" disabled={!food.isAvailable || !restaurant?.acceptingOrders} onClick={() => cart.add(food)}>
                  {!food.isAvailable ? 'Unavailable' : restaurant?.acceptingOrders ? 'Add to cart' : 'Ordering closed'}
                </button>
              </div>
            </article>
          ))}
        </div>}
    </section>
  );
}

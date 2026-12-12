import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../src/store.jsx';
import App from '../../src/App.jsx';
import Home from '../../src/pages/Home.jsx';
import ProductDetail from '../../src/pages/ProductDetail.jsx';
import Products from '../../src/pages/Products.jsx';
import Cart from '../../src/pages/Cart.jsx';
import Wishlist from '../../src/pages/Wishlist.jsx';
import Login from '../../src/pages/Login.jsx';
import '../../src/index.css';
import '../../src/styles.css';

window.__qaMount = { phase: 'config-request', code: null };
const origin = import.meta.env.VITE_API_URL.replace(/\/api$/, '');
const config = await fetch(origin + '/__qa_ui/config').then(reply => reply.json());
if (config.authenticated) {
  localStorage.setItem('qa_retail_token', config.token);
  localStorage.setItem('qa_retail_user', JSON.stringify(config.user));
}
function LocationProbe() {
  React.useEffect(() => { window.__qaMount = { phase: 'mounted', code: null }; }, []);
  const location = useLocation();
  return <output data-testid="fixture-location">{location.pathname + location.search}</output>;
}
const cp = config.cp;
const initial = ['CP-035','CP-036'].includes(cp) ? '/catalogo/Calzado' :
  cp === 'CP-020' ? '/cart' : cp === 'CP-070' ? '/products/1' : '/';
function Target() {
  // Search deliberately uses the unmodified production route assembly: never repair /catalogo here.
  if (cp === 'CP-011') return <App />;
  return <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/catalogo/:categoria" element={<Products />} />
    <Route path="/products/:id" element={<ProductDetail />} />
    <Route path="/cart" element={<Cart />} />
    <Route path="/wishlist" element={<Wishlist />} />
    <Route path="/login" element={<Login />} />
  </Routes>;
}
createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[initial]}><AuthProvider><LocationProbe /><Target /></AuthProvider></MemoryRouter>,
);

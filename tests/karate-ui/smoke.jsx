import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../src/store.jsx';
import ProductTile from '../../src/components/ProductTile.jsx';
import '../../src/index.css';
window.__qaMount = { phase: 'render-request', code: null };
function Smoke() {
  React.useEffect(() => { window.__qaMount = { phase: 'mounted', code: null }; }, []);
  return <ProductTile product={{ id: 1, name: 'Synthetic component smoke', category: 'Calzado', price: 18990, stock: 6,
    imageUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }} />;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><AuthProvider><Smoke /></AuthProvider></MemoryRouter>);

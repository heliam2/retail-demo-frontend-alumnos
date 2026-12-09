import { DATOS, rutas } from './fixture.js';

export class Encabezado {
  constructor(page) {
    this.page = page;
    this.usuario = page.getByTestId('nav-username');
    this.menu = page.getByTestId('nav-user-menu');
    this.salir = page.getByTestId('nav-logout');
    this.inicio = page.getByTestId('nav-brand');
    this.contador = page.getByTestId('cart-count');
    this.carro = page.getByTestId('nav-cart');
    this.buscador = page.getByTestId('search-input').filter({ visible: true });
  }

  async cerrarSesion() {
    await this.menu.click();
    await this.salir.click();
    await this.usuario.waitFor({ state: 'hidden' });
  }

  async buscar(texto) {
    await this.buscador.fill(texto);
    await this.buscador.press('Enter');
  }

  async abrirPedidos() {
    await this.menu.click();
    await this.page.getByTestId('nav-user-dropdown').getByRole('menuitem', { name: /mis pedidos/i }).click();
  }
}

export class Catalogo {
  constructor(page) {
    this.page = page;
    this.destacados = page.getByTestId('featured-grid');
    this.resultados = page.getByTestId('products-grid');
    this.sinResultados = page.getByTestId('products-empty');
    this.categoriaCalzado = page.getByTestId(`category-card-${DATOS.calzado}`);
    this.recuperarNavegacion = page.getByTestId('nav-brand');
  }

  tarjeta(producto) { return this.page.getByTestId(`product-card-${producto.id}`); }
  precio(producto) { return this.tarjeta(producto).getByTestId('product-price'); }
  stock(producto) { return this.tarjeta(producto).getByTestId('stock-badge'); }
  corazon(producto) { return this.tarjeta(producto).getByTestId(`toggle-wishlist-${producto.id}`); }
  detalle(producto) { return this.tarjeta(producto).getByTestId(`view-product-${producto.id}`); }
  abrirCalzado() { return this.page.goto(rutas.categoria(DATOS.calzado)); }
}

export class Favoritos {
  constructor(page) {
    this.page = page;
    this.vacio = page.getByTestId('wishlist-empty');
    this.aviso = page.getByTestId('wishlist-notice');
  }

  abrir() { return this.page.goto(rutas.favoritos); }
  item(producto) { return this.page.getByTestId(`wishlist-item-${producto.id}`); }
  agregarAlCarro(producto) { return this.item(producto).getByTestId(`add-cart-wishlist-${producto.id}`); }
}

export class Direcciones {
  constructor(page) {
    this.page = page;
    this.agregar = page.getByTestId('add-address-btn');
    this.lista = page.getByTestId('addresses-list');
    this.vacia = page.getByTestId('addresses-empty');
    this.etiqueta = page.getByTestId('address-label');
    this.calle = page.getByTestId('address-street');
    this.region = page.getByTestId('address-region');
    this.comuna = page.getByTestId('address-city');
    this.guardar = page.getByTestId('save-address-btn');
  }

  abrir() { return this.page.goto(rutas.direcciones); }

  async completar(direccion) {
    await this.etiqueta.fill(direccion.label);
    await this.calle.fill(direccion.street);
    await this.region.selectOption(direccion.region);
    await this.comuna.selectOption(direccion.city);
  }
}

export class Perfil {
  constructor(page) {
    this.page = page;
    this.editar = page.getByTestId('profile-edit-btn');
    this.guardar = page.getByTestId('profile-save-btn');
    this.guardado = page.getByTestId('profile-saved');
  }

  abrir() { return this.page.goto(rutas.perfil); }

  valor(campo) { return this.page.getByTestId(`profile-value-${campo}`); }

  async completar(datos) {
    for (const [campo, valor] of Object.entries(datos)) {
      await this.page.getByTestId(`profile-input-${campo}`).fill(valor);
    }
  }
}

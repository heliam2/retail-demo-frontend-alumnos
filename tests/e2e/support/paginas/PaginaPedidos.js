export class PaginaPedidos {
  constructor(page) {
    this.page = page;
    this.lista = page.getByTestId('orders-stack');
  }

  pedido(id) {
    return this.page.getByTestId(`order-${id}`);
  }

  estado(id) {
    return this.page.getByTestId(`order-status-${id}`);
  }

  titulos() { return this.lista.getByRole('heading', { level: 2 }); }
  enlace(id) { return this.pedido(id).getByTestId(`track-order-${id}`); }
}

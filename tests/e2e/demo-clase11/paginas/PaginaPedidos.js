export class PaginaPedidos {
  constructor(page) {
    this.page = page;
  }

  pedido(id) {
    return this.page.getByTestId(`order-${id}`);
  }

  estado(id) {
    return this.page.getByTestId(`order-status-${id}`);
  }
}

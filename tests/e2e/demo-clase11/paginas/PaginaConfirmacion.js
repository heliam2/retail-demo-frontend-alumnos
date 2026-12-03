export class PaginaConfirmacion {
  constructor(page) {
    this.page = page;
    this.confirmacion = page.getByTestId('order-confirmation');
    this.estado = page.getByTestId('order-status');
    this.total = page.getByTestId('order-total');
    this.verPedidos = page.getByTestId('view-all-orders-btn');
  }
}

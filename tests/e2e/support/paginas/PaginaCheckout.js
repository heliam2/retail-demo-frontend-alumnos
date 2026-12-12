export class PaginaCheckout {
  constructor(page) {
    this.page = page;
    this.resumen = page.getByTestId('order-summary');
    this.ivaPattern = /^IVA\s*\(\s*(\d{1,3})\s*%\s*\)$/i;
    this.ivaLabel = this.resumen.getByText(this.ivaPattern);
    this.ivaAmount = this.ivaLabel.locator('..').locator(':scope > span').last();
    this.envio = this.resumen.getByText('Envío', { exact: true }).locator('..').locator(':scope > span').last();
    this.total = page.getByTestId('summary-total').locator(':scope > span').last();
    this.error = page.getByTestId('checkout-error');
    this.destinatario = page.getByTestId('recipient-name-input');
    this.direccion = page.getByTestId('address-input');
    this.region = page.getByTestId('region-select');
    this.comuna = page.getByTestId('comuna-select');
    this.webpay = page.getByTestId('payment-webpay');
    this.confirmar = page.getByTestId('confirm-purchase-btn');
  }

  async cotizar() {
    await this.resumen.waitFor();
    const response = this.page.waitForResponse((res) =>
      res.url().endsWith('/api/orders/quote') && res.request().method() === 'POST');
    await this.page.getByTestId('apply-coupon-btn').click();
    return response;
  }

  async completar(datos) {
    await this.destinatario.fill(datos.destinatario);
    await this.direccion.fill(datos.direccion);
    await this.region.selectOption(datos.region);
    await this.comuna.selectOption(datos.comuna);
    await this.webpay.check();
  }

  async finalizar() {
    const response = this.page.waitForResponse((res) =>
      res.url().endsWith('/api/orders/checkout') && res.request().method() === 'POST');
    await this.confirmar.click();
    return response;
  }
}

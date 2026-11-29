import QRCode from 'qrcode';

/**
 * Encode ONLY the opaque ticket code in the QR — never PII, payment data, or
 * anything that could be used to forge a different ticket. Validation happens
 * server-side against the stored Ticket row on every check-in.
 */
export async function ticketQrDataUrl(ticketCode: string): Promise<string> {
  return QRCode.toDataURL(ticketCode, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

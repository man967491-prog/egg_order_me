'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, Copy, QrCode } from 'lucide-react';
import QRCode from 'qrcode';

type Intent = { intentId: string; amount: string; merchantName: string; receiverMobile?: string | null; transactionRef: string; expiresAt: string; paymentUri: string };

export default function UpiPayment({ payableAmount }: { payableAmount: string }) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const [utr, setUtr] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [returned, setReturned] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [qrImage, setQrImage] = useState('');

  useEffect(() => {
    if (!intent) { setQrImage(''); return; }
    let active = true;
    void QRCode.toDataURL(intent.paymentUri, { width: 220, margin: 2, errorCorrectionLevel: 'M' })
      .then(image => { if (active) setQrImage(image); })
      .catch(() => { if (active) setError('QR code could not be generated. Use Open UPI app instead.'); });
    return () => { active = false; };
  }, [intent]);

  useEffect(() => {
    let leftForUpi = false;
    const onVisibility = () => { if (document.visibilityState === 'hidden') leftForUpi = true; else if (leftForUpi) setReturned(true); };
    const onFocus = () => { if (leftForUpi) setReturned(true); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => { document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('focus', onFocus); };
  }, []);

  async function startPayment() {
    setLoading(true); setError(''); setReturned(false); setSubmitted(false);
    try {
      const response = await fetch('/api/payments/upi', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
        body: '{}',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start UPI payment.');
      const nextIntent = data as Intent;
      setIntent(nextIntent);
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) window.location.assign(nextIntent.paymentUri);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not start UPI payment.'); }
    finally { setLoading(false); }
  }

  async function submitUtr(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!intent) return;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/payments/upi/${encodeURIComponent(intent.intentId)}`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
        body: JSON.stringify({ utr }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not submit the payment for verification.');
      setSubmitted(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not submit the payment for verification.'); }
    finally { setLoading(false); }
  }

  async function copyReference() {
    if (!intent) return;
    try { await navigator.clipboard.writeText(intent.transactionRef); } catch { setError('Copy the reference manually: ' + intent.transactionRef); }
  }

  async function copyReceiverMobile() {
    if (!intent?.receiverMobile) return;
    try { await navigator.clipboard.writeText(intent.receiverMobile); }
    catch { setError('Copy the receiver mobile number manually: ' + intent.receiverMobile); }
  }

  async function cancelPayment() {
    if (!intent) return;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/payments/upi/${encodeURIComponent(intent.intentId)}`, { method: 'DELETE', credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not cancel this payment attempt.');
      setIntent(null); setReturned(false); setUtr('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not cancel this payment attempt.'); }
    finally { setLoading(false); }
  }

  if (submitted) return <section className="panel upi-panel" aria-live="polite">
    <h2>Payment submitted for verification</h2>
    <p>We’ve recorded your UTR and payment notice. Your balance will change only after an administrator verifies the payment.</p>
    <span className="badge PENDING">PENDING VERIFICATION</span>
  </section>;

  return <section className="panel upi-panel">
    <div className="panel-head"><div><div className="panel-title">Pay with UPI</div><div className="panel-subtitle">Pay the current outstanding amount. Staff verification is required before your balance changes.</div></div><QrCode size={20} aria-hidden="true"/></div>
    {!intent ? <>
      <div className="upi-payable-summary"><span>Current payable balance</span><strong>₹{Number(payableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
      <button className="primary-button" type="button" onClick={() => void startPayment()} disabled={loading}>
        <ArrowUpRight size={16}/>{loading ? 'Preparing secure payment…' : 'Pay outstanding balance with UPI'}
      </button>
      <p className="panel-subtitle">The payable amount is calculated from your live account balance.</p>
    </> : <>
      <div className="upi-payment-details">
        <div><span>Payable amount</span><strong>₹{Number(intent.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
        <div><span>Pay to</span><strong>{intent.merchantName}</strong></div>
        <div><span>Reference</span><strong>{intent.transactionRef} <button type="button" className="text-button" onClick={() => void copyReference()} aria-label="Copy transaction reference"><Copy size={14}/></button></strong></div>
      </div>
      {intent.receiverMobile && <div className="upi-mobile-fallback">
        <div><span>Alternative: receiver mobile number</span><strong>{intent.receiverMobile}</strong></div>
        <button className="secondary-button" type="button" onClick={() => void copyReceiverMobile()}><Copy size={14}/>Copy receiver number</button>
        <p>In your UPI app, choose “Pay by mobile number” or “Pay anyone” and enter this number. This works only if the receiver has registered it as a UPI Number. Confirm the recipient’s name in the app before paying.</p>
      </div>}
      <a className="secondary-button upi-open-link" href={intent.paymentUri}><ArrowUpRight size={15}/>Open UPI app</a>
      <div className="upi-qr-fallback">
        <p><b>On a desktop?</b> Scan this QR with a UPI app on your phone.</p>
        {qrImage ? <img src={qrImage} width="220" height="220" alt={`UPI payment QR for ₹${intent.amount} to ${intent.merchantName}`} /> : <span className="panel-subtitle">Generating QR…</span>}
      </div>
      <div className="notice" role="status">{returned ? 'Welcome back. If you completed payment, enter the UTR below. This does not confirm payment automatically.' : 'After paying, return here and submit the UTR shown by your UPI app.'}</div>
      <button className="primary-button" type="button" onClick={() => setReturned(true)}><Check size={15}/>I’ve completed the payment</button>
      {returned && <form onSubmit={submitUtr}>
        <div className="field"><label htmlFor="upi-utr">UPI UTR / transaction reference</label><input id="upi-utr" name="utr" value={utr} onChange={event => setUtr(event.target.value)} minLength={6} maxLength={30} autoComplete="off" required placeholder="Enter the bank UTR" /></div>
        <p className="panel-subtitle">Your payment will remain pending until staff verifies the UTR.</p>
        <button className="primary-button" type="submit" disabled={loading || utr.trim().length < 6}>{loading ? 'Submitting…' : 'Submit for verification'}</button>
      </form>}
      <button className="text-button" type="button" disabled={loading} onClick={() => void cancelPayment()}>Cancel this payment attempt</button>
    </>}
    {error && <div className="notice danger" role="alert">{error}</div>}
  </section>;
}

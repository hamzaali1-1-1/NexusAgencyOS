import { useCallback, useEffect, useState } from 'react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';
import { formatCurrency } from '../utils/format';

export default function Invoices() {
  const { user, workspaceSettings } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [invoices, setInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [paymentForm, setPaymentForm] = useState({ amount: '', paidAt: new Date().toISOString().slice(0, 10), method: 'bank_transfer', reference: '', note: '' });

  const now = new Date();
  const defaultStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
  const defaultEnd = now.toISOString().slice(0, 10);

  const [form, setForm] = useState({
    clientId: '',
    periodStart: defaultStart,
    periodEnd: defaultEnd,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const requests = [http.get('/invoices')];
      if (isAdmin) requests.push(http.get('/clients'));
      const [invRes, clientRes] = await Promise.all(requests);
      setInvoices(invRes.invoices || []);
      if (clientRes) setClients(clientRes.clients || []);
    } catch (err) {
      setError(err.message || 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useRealtimeRefresh(loadData);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await http.post('/invoices/generate', form);
      setSuccess(`Generated invoice ${res.invoice.invoiceNumber}.`);
      setSelectedInvoice(res.invoice);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to generate invoice');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    setError('');
    setSuccess('');
    try {
      const res = await http.patch(`/invoices/${id}/status`, { status });
      setInvoices((prev) => prev.map((inv) => (inv._id === id ? res.invoice : inv)));
      if (selectedInvoice?._id === id) setSelectedInvoice(res.invoice);
      setSuccess(`Invoice updated to ${status}.`);
    } catch (err) {
      setError(err.message || 'Failed to update invoice status');
    }
  };

  const handlePayment = async (event) => {
    event.preventDefault();
    if (!selectedInvoice) return;
    setError(''); setSuccess(''); setSaving(true);
    try {
      const result = await http.post(`/invoices/${selectedInvoice._id}/payments`, { ...paymentForm, amount: Number(paymentForm.amount) });
      setInvoices((current) => current.map((invoice) => invoice._id === result.invoice._id ? result.invoice : invoice));
      setSelectedInvoice(result.invoice);
      setPaymentForm({ ...paymentForm, amount: '', reference: '', note: '' });
      setSuccess('Payment recorded.');
    } catch (err) { setError(err.message || 'Unable to record payment'); }
    finally { setSaving(false); }
  };

  const handleDownloadPdf = async (invoice) => {
    setError('');
    try {
      const blob = await http.downloadBlob(`/invoices/${invoice._id}/pdf`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoice.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to download PDF');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Invoices</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {isAdmin && (
        <div className="card">
          <h2>Generate Invoice from Uninvoiced Time Logs</h2>
          <form onSubmit={handleGenerate} className="form-grid">
            <div className="form-field">
              <label htmlFor="inv-client">Client</label>
              <select
                id="inv-client"
                className="select"
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="">Select client...</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company} ({c.name})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="inv-start">Period Start</label>
              <input
                id="inv-start"
                className="input"
                type="date"
                required
                value={form.periodStart}
                onChange={(e) => setForm({ ...form, periodStart: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label htmlFor="inv-end">Period End</label>
              <input
                id="inv-end"
                className="input"
                type="date"
                required
                value={form.periodEnd}
                onChange={(e) => setForm({ ...form, periodEnd: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Generating...' : 'Generate Invoice'}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Invoice History</h2>
        {loading ? (
          <div className="loading-box">Loading invoices...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Period</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv._id}>
                    <td><strong>{inv.invoiceNumber}</strong></td>
                    <td>{inv.client?.company || inv.client?.name || '-'}</td>
                    <td>
                      {new Date(inv.periodStart).toISOString().slice(0, 10)} to{' '}
                      {new Date(inv.periodEnd).toISOString().slice(0, 10)}
                    </td>
                    <td>{inv.items?.length || 0}</td>
                    <td><strong>{formatCurrency(inv.total, inv.currency || workspaceSettings?.currency)}</strong></td>
                    <td>{formatCurrency(inv.amountPaid || 0, inv.currency || workspaceSettings?.currency)}</td>
                    <td>{formatCurrency(Math.max(0, Number(inv.total || 0) - Number(inv.amountPaid || 0)), inv.currency || workspaceSettings?.currency)}</td>
                    <td>
                      {isAdmin && ['draft', 'sent'].includes(inv.status) ? (
                        <select
                          className="select"
                          style={{ width: 'auto', padding: '4px 8px' }}
                          value={inv.status}
                          onChange={(e) => handleStatusChange(inv._id, e.target.value)}
                        >
                          <option value="draft">draft</option>
                          <option value="sent">sent</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      ) : (
                        <span className={`badge badge-${inv.status}`}>{inv.status}</span>
                      )}
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setSelectedInvoice(selectedInvoice?._id === inv._id ? null : inv)
                          }
                        >
                          {selectedInvoice?._id === inv._id ? 'Hide Items' : 'Details'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleDownloadPdf(inv)}
                        >
                          Download PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={9} style={{ color: '#64748b' }}>
                      No invoices found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedInvoice && (
        <div className="card">
          <div className="page-header" style={{ marginBottom: '12px' }}>
            <h2 style={{ margin: 0 }}>
              Line Items — {selectedInvoice.invoiceNumber}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedInvoice(null)}
            >
              Close
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Hours</th>
                  <th>Rate</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {(selectedInvoice.items || []).map((item, idx) => (
                  <tr key={idx}>
                    <td>{item.description}</td>
                    <td>{Number(item.hours).toFixed(2)}</td>
                    <td>{formatCurrency(item.rate, selectedInvoice.currency || workspaceSettings?.currency)}</td>
                    <td>{formatCurrency(item.amount, selectedInvoice.currency || workspaceSettings?.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="invoice-payment-summary"><span>Total <strong>{formatCurrency(selectedInvoice.total, selectedInvoice.currency)}</strong></span><span>Paid <strong>{formatCurrency(selectedInvoice.amountPaid || 0, selectedInvoice.currency)}</strong></span><span>Balance <strong>{formatCurrency(Math.max(0, Number(selectedInvoice.total || 0) - Number(selectedInvoice.amountPaid || 0)), selectedInvoice.currency)}</strong></span></div>
          <h3 className="payment-heading">Payment history</h3>
          {selectedInvoice.payments?.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Reference</th><th>Note</th></tr></thead><tbody>{selectedInvoice.payments.map((payment) => <tr key={payment._id || `${payment.paidAt}-${payment.amount}`}><td>{new Date(payment.paidAt).toLocaleDateString()}</td><td>{formatCurrency(payment.amount, selectedInvoice.currency)}</td><td>{payment.method.replace('_', ' ')}</td><td>{payment.reference || '—'}</td><td>{payment.note || '—'}</td></tr>)}</tbody></table></div> : <p className="payment-empty">No payments recorded.</p>}
          {isAdmin && !['draft', 'paid', 'cancelled'].includes(selectedInvoice.status) && Number(selectedInvoice.total) > Number(selectedInvoice.amountPaid || 0) && <form className="payment-form" onSubmit={handlePayment}><h3>Record a payment</h3><label>Amount<input className="input" type="number" min="0.01" max={(Number(selectedInvoice.total) - Number(selectedInvoice.amountPaid || 0)).toFixed(2)} step="0.01" required value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} /></label><label>Paid on<input className="input" type="date" required value={paymentForm.paidAt} onChange={(e) => setPaymentForm({ ...paymentForm, paidAt: e.target.value })} /></label><label>Method<select className="select" value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option></select></label><label>Reference<input className="input" maxLength="120" value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} /></label><label>Note<input className="input" maxLength="500" value={paymentForm.note} onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })} /></label><button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Record payment'}</button></form>}
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { apiRequest, type AuthSession } from './api/client';

interface ServiceItem {
  id: string;
  name: string;
  duration_minutes: number;
  price: number;
}

interface AppointmentItem {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  status: string;
}

interface InvoiceLine {
  description: string;
  quantity: number;
  unit_price: number;
}

interface InvoiceItem {
  id: string;
  invoice_number: string;
  doc_type: 'quote' | 'invoice';
  status: string;
  items: InvoiceLine[];
  subtotal: number;
  tax_rate: number;
  total: number;
}

interface MemberItem {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

const WORKSPACES = [
  {
    id: 'apex',
    name: 'Apex Wellness Studio',
    slug: 'apex-wellness-studio',
    defaultEmail: 'admin@apexwellness.io',
  },
  {
    id: 'metro',
    name: 'Metro Auto Care',
    slug: 'metro-auto-care',
    defaultEmail: 'admin@metroautocare.io',
  },
];

export function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [email, setEmail] = useState('admin@apexwellness.io');
  const [password, setPassword] = useState('ServiceFlow@2026');
  const [tenantSlug, setTenantSlug] = useState('apex-wellness-studio');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [busyAppointmentId, setBusyAppointmentId] = useState<string | null>(null);
  const [appointmentError, setAppointmentError] = useState<string | null>(null);

  const handleConfirmAppointment = async (appointmentId: string) => {
    if (!session) return;
    setAppointmentError(null);
    setBusyAppointmentId(appointmentId);
    try {
      const updated = await apiRequest<AppointmentItem>(
        `/appointments/${appointmentId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'confirmed' }),
        },
        session
      );
      setAppointments((prev) =>
        prev.map((item) => (item.id === appointmentId ? { ...item, ...updated } : item))
      );
    } catch (err) {
      setAppointmentError(err instanceof Error ? err.message : 'Failed to confirm booking.');
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const handleDeleteAppointment = async (appointmentId: string) => {
    if (!session) return;
    setAppointmentError(null);
    setBusyAppointmentId(appointmentId);
    try {
      await apiRequest<void>(
        `/appointments/${appointmentId}`,
        { method: 'DELETE' },
        session
      );
      setAppointments((prev) => prev.filter((item) => item.id !== appointmentId));
    } catch (err) {
      setAppointmentError(err instanceof Error ? err.message : 'Failed to delete booking.');
    } finally {
      setBusyAppointmentId(null);
    }
  };

  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [invoiceNotice, setInvoiceNotice] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [, setMembers] = useState<MemberItem[]>([]);

  // Quick Book state
  const [bookingTitle, setBookingTitle] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');

  // Split-screen Invoice Builder state
  const [docType, setDocType] = useState<'quote' | 'invoice'>('invoice');
  const [taxRate, setTaxRate] = useState(18);
  const [lineDesc, setLineDesc] = useState('Consultation Session');
  const [lineQty, setLineQty] = useState(1);
  const [linePrice, setLinePrice] = useState(150);

  async function loginToWorkspace(targetEmail: string, targetPassword: string, targetSlug: string) {
    setLoading(true);
    setAuthError(null);
    try {
      const tokenData = await apiRequest<AuthSession>('/auth/login/json', {
        method: 'POST',
        body: JSON.stringify({
          email: targetEmail,
          password: targetPassword,
          tenant_slug: targetSlug,
        }),
      });
      setSession(tokenData);
      setTenantSlug(targetSlug);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function loadWorkspaceData(activeSession: AuthSession) {
    try {
      const [svc, appts, invs, mems] = await Promise.all([
        apiRequest<ServiceItem[]>('/services', {}, activeSession),
        apiRequest<AppointmentItem[]>('/appointments', {}, activeSession),
        apiRequest<InvoiceItem[]>('/invoices', {}, activeSession),
        apiRequest<MemberItem[]>('/tenants/members', {}, activeSession),
      ]);
      setServices(svc);
      setAppointments(appts);
      setInvoices(invs);
      setMembers(mems);

      if (svc[0] && !selectedServiceId) setSelectedServiceId(svc[0].id);
      const customer = mems.find((m) => m.role === 'customer') || mems[0];
      if (customer) setSelectedCustomerId(customer.id);
    } catch {
      // Keep existing state if a role lacks read access
    }
  }

  useEffect(() => {
    if (session) {
      void loadWorkspaceData(session);
    }
  }, [session]);

  function handleWorkspaceSwitch(slug: string) {
    const ws = WORKSPACES.find((w) => w.slug === slug);
    const nextEmail = ws?.defaultEmail || email;
    setEmail(nextEmail);
    void loginToWorkspace(nextEmail, password, slug);
  }

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !bookingTitle.trim() || !selectedCustomerId) return;

    const now = new Date();
    const startsAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    const endsAt = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

    await apiRequest<AppointmentItem>(
      '/appointments',
      {
        method: 'POST',
        body: JSON.stringify({
          customer_id: selectedCustomerId,
          service_id: selectedServiceId || null,
          title: bookingTitle.trim(),
          starts_at: startsAt,
          ends_at: endsAt,
        }),
      },
      session
    );
    setBookingTitle('');
    await loadWorkspaceData(session);
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    setInvoiceNotice(null);
    setInvoiceError(null);

    if (isSavingInvoice) return;
    if (!session) {
      setInvoiceError('Please sign in first.');
      return;
    }
    if (!selectedCustomerId) {
      setInvoiceError('No customer selected for this tenant.');
      return;
    }

    setIsSavingInvoice(true);
    try {
      const created = await apiRequest<InvoiceItem>(
        '/invoices',
        {
          method: 'POST',
          body: JSON.stringify({
            customer_id: selectedCustomerId,
            doc_type: docType,
            tax_rate: Number(taxRate),
            items: [
              {
                description: lineDesc.trim() || 'Service Item',
                quantity: Number(lineQty),
                unit_price: Number(linePrice),
              },
            ],
          }),
        },
        session
      );
      await loadWorkspaceData(session);
      setInvoiceNotice(`Saved ${created.doc_type} (${created.invoice_number}).`);
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Failed to save quote/invoice.');
    } finally {
      setIsSavingInvoice(false);
    }
  }

  async function handleVoidInvoice(inv: InvoiceItem) {
    if (!session || busyInvoiceId) return;
    setInvoiceNotice(null);
    setInvoiceError(null);
    setBusyInvoiceId(inv.id);
    try {
      await apiRequest<InvoiceItem>(
        `/invoices/${inv.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'void' }),
        },
        session
      );
      await loadWorkspaceData(session);
      setInvoiceNotice(`Marked ${inv.invoice_number} as void.`);
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Failed to void record.');
    } finally {
      setBusyInvoiceId(null);
    }
  }

  async function handleDeleteDraft(inv: InvoiceItem) {
    if (!session || busyInvoiceId) return;
    if (inv.status !== 'draft') {
      setInvoiceError('Only draft records can be deleted; use Void for issued records.');
      return;
    }
    setInvoiceNotice(null);
    setInvoiceError(null);
    setBusyInvoiceId(inv.id);
    try {
      await apiRequest<void>(
        `/invoices/${inv.id}`,
        {
          method: 'DELETE',
        },
        session
      );
      await loadWorkspaceData(session);
      setInvoiceNotice(`Deleted draft ${inv.invoice_number}.`);
    } catch (err) {
      setInvoiceError(err instanceof Error ? err.message : 'Failed to delete draft.');
    } finally {
      setBusyInvoiceId(null);
    }
  }

  const previewSubtotal = useMemo(
    () => Number((lineQty * linePrice).toFixed(2)),
    [lineQty, linePrice]
  );
  const previewTotal = useMemo(
    () => Number((previewSubtotal * (1 + taxRate / 100)).toFixed(2)),
    [previewSubtotal, taxRate]
  );

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090A0F] p-6 text-slate-100">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loginToWorkspace(email, password, tenantSlug);
          }}
          className="w-full max-w-md space-y-4 rounded-2xl border border-[#1E2433] bg-[#131722] p-7 shadow-2xl"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              ServiceFlow SaaS
            </p>
            <h1 className="mt-1 text-xl font-semibold text-white">Sign in to Workspace</h1>
          </div>

          <label className="block text-xs text-slate-400">
            Workspace
            <select
              value={tenantSlug}
              onChange={(e) => {
                const slug = e.target.value;
                setTenantSlug(slug);
                const ws = WORKSPACES.find((w) => w.slug === slug);
                if (ws) setEmail(ws.defaultEmail);
              }}
              className="mt-1 w-full rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-slate-100"
            >
              {WORKSPACES.map((ws) => (
                <option key={ws.id} value={ws.slug}>
                  {ws.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs text-slate-400">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-slate-100"
            />
          </label>

          <label className="block text-xs text-slate-400">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-slate-100"
            />
          </label>

          {authError && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {authError}
            </p>
          )}

          {invoiceError && <p className="text-xs text-rose-400">{invoiceError}</p>}
          {invoiceNotice && <p className="text-xs text-emerald-400">{invoiceNotice}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#6366F1] py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Continue'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      session={session}
      workspaces={WORKSPACES}
      onWorkspaceSwitch={handleWorkspaceSwitch}
    >
      {activeTab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#1E2433] bg-[#131722] p-5">
            <p className="text-xs text-slate-400">Active Services</p>
            <p className="mt-2 text-2xl font-semibold text-white">{services.length}</p>
          </div>
          <div className="rounded-xl border border-[#1E2433] bg-[#131722] p-5">
            <p className="text-xs text-slate-400">Scheduled Bookings</p>
            <p className="mt-2 text-2xl font-semibold text-white">{appointments.length}</p>
          </div>
          <div className="rounded-xl border border-[#1E2433] bg-[#131722] p-5">
            <p className="text-xs text-slate-400">Quotes & Invoices</p>
            <p className="mt-2 text-2xl font-semibold text-white">{invoices.length}</p>
          </div>
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateBooking}
            className="space-y-3 rounded-xl border border-[#1E2433] bg-[#131722] p-5"
          >
            <h2 className="text-sm font-semibold text-white">Quick Book</h2>
            <input
              type="text"
              value={bookingTitle}
              onChange={(e) => setBookingTitle(e.target.value)}
              placeholder="Appointment title"
              className="w-full rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-white"
            />
            <select
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="w-full rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-white"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (${s.price})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#6366F1] py-2 text-sm font-medium text-white hover:bg-indigo-500"
              disabled={isSavingInvoice}
            >
              Create Booking
            </button>
          </form>

          <div className="space-y-3 lg:col-span-2">
            {appointmentError && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {appointmentError}
              </p>
            )}
            {appointments.map((appt) => {
              const isBusy = busyAppointmentId === appt.id;
              return (
                <div
                  key={appt.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[#1E2433] bg-[#131722] p-4"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{appt.title}</p>
                    <p className="text-xs text-slate-400">
                      {new Date(appt.starts_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs text-indigo-300">
                      {appt.status}
                    </span>
                    {appt.status !== 'confirmed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmAppointment(appt.id)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {isBusy ? 'Saving...' : 'Confirm'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteAppointment(appt.id)}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'invoices' && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateInvoice}
              className="space-y-3 rounded-xl border border-[#1E2433] bg-[#131722] p-5"
            >
              <h2 className="text-sm font-semibold text-white">Quote & Invoice Builder</h2>
              <div className="flex gap-2">
                {(['quote', 'invoice'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setDocType(type)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                      docType === type
                        ? 'bg-[#6366F1] text-white'
                        : 'border border-[#1E2433] bg-[#090A0F] text-slate-400'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={lineDesc}
                onChange={(e) => setLineDesc(e.target.value)}
                className="w-full rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLineQty((q) => Math.max(1, Number(q || 1) - 1))}
                    className="rounded-lg border border-[#2A3246] bg-[#181D2B] px-3 py-2 text-sm font-semibold text-white hover:bg-[#232A3E]"
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={lineQty}
                    onChange={(e) => setLineQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-center text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setLineQty((q) => Math.max(1, Number(q || 1) + 1))}
                    className="rounded-lg border border-[#2A3246] bg-[#181D2B] px-3 py-2 text-sm font-semibold text-white hover:bg-[#232A3E]"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  value={linePrice}
                  onChange={(e) => setLinePrice(Number(e.target.value))}
                  className="rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="rounded-lg border border-[#1E2433] bg-[#090A0F] px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#6366F1] py-2 text-sm font-medium text-white hover:bg-indigo-500"
                disabled={isSavingInvoice}
              >
                Save {docType === 'quote' ? 'Quote' : 'Invoice'}
              </button>
            </form>

            <div className="rounded-xl bg-white p-8 text-slate-900 shadow-xl">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Live A4 Preview
                  </p>
                  <h3 className="text-xl font-bold capitalize">{docType}</h3>
                </div>
                <p className="text-sm text-slate-500">{session.tenant_slug}</p>
              </div>
              <div className="mt-6 flex justify-between text-sm">
                <span>
                  {lineDesc} × {lineQty}
                </span>
                <span className="font-medium">${previewSubtotal.toFixed(2)}</span>
              </div>
              <div className="mt-6 space-y-1 border-t border-slate-200 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Tax ({taxRate}%)</span>
                  <span>${(previewTotal - previewSubtotal).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <span>Total</span>
                  <span>${previewTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-[#1E2433] bg-[#131722] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Saved Quotes & Invoices ({invoices.length})
              </h3>
              {session && (
                <button
                  type="button"
                  onClick={() => void loadWorkspaceData(session)}
                  className="rounded-lg border border-[#2A3246] px-3 py-1 text-xs text-slate-200 hover:bg-[#1B2130]"
                >
                  Refresh
                </button>
              )}
            </div>
            {invoiceNotice && (
              <p className="mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                {invoiceNotice}
              </p>
            )}
            {invoiceError && (
              <p className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {invoiceError}
              </p>
            )}
            {invoices.length === 0 ? (
              <p className="text-xs text-slate-400">No saved quotes or invoices yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="border-b border-[#1E2433] text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Number</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => {
                      const isBusy = busyInvoiceId === inv.id;
                      const canVoid = inv.status === 'draft' || inv.status === 'sent';
                      return (
                        <tr key={inv.id} className="border-b border-[#1E2433]/60">
                          <td className="py-2 pr-3 font-medium text-white">{inv.invoice_number}</td>
                          <td className="py-2 pr-3 uppercase">{inv.doc_type}</td>
                          <td className="py-2 pr-3">{inv.status}</td>
                          <td className="py-2 pr-3 text-right">
                            ${Number(inv.total ?? inv.subtotal).toFixed(2)}
                          </td>
                          <td className="py-2 text-right">
                            <div className="inline-flex gap-2">
                              {inv.status === 'draft' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteDraft(inv)}
                                  className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              )}
                              {canVoid && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleVoidInvoice(inv)}
                                  className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                                >
                                  Void
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}

export default App;
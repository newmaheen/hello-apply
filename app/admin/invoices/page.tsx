'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import QRCode from 'qrcode'

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [checkingAuth, setCheckingAuth] = useState(true)

  // Form states
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [serviceTitle, setServiceTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidAmount, setPaidAmount] = useState('')
  const [issuedAt, setIssuedAt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'success' | 'error' | ''>('')

  // QR Modal state
  const [qrModalData, setQrModalData] = useState<{
    invoiceNumber: string
    clientName: string
    qrDataUrl: string
    verifyUrl: string
  } | null>(null)

  // PDF / Print Preview Modal state
  const [pdfInvoice, setPdfInvoice] = useState<{
    data: any
    qrDataUrl: string
    verifyUrl: string
  } | null>(null)

  const router = useRouter()

  const totalNum = Math.max(0, Number(amount) || 0)
  const paidNum = Math.max(0, Math.min(Number(paidAmount) || 0, totalNum))
  const dueNum = Math.max(0, totalNum - paidNum)

  const getComputedStatus = (total: number, paid: number) => {
    if (total > 0 && paid >= total) return 'paid'
    if (paid > 0 && paid < total) return 'partial'
    return 'unpaid'
  }

  const getBaseUrl = () => {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '')
    if (envUrl) return envUrl
    return typeof window !== 'undefined' ? window.location.origin : ''
  }

  const generateDefaultInvoiceNo = () => {
    const randomPart = Math.floor(1000 + Math.random() * 9000)
    return `HA-${new Date().getFullYear()}-${randomPart}`
  }

  useEffect(() => {
    setIssuedAt(new Date().toISOString().split('T')[0])
    setInvoiceNumber(generateDefaultInvoiceNo())
    async function verifyAuth() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        router.push('/admin/login')
      } else {
        setCheckingAuth(false)
        fetchInvoices()
      }
    }
    verifyAuth()
  }, [router])

  const fetchInvoices = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('invoices')
      .select('*')
      .order('created_at', { ascending: false })

    if (!error && data) {
      setInvoices(data)
    }
    setLoading(false)
  }

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setMessage('')

    try {
      const cleanInv = invoiceNumber.trim().toUpperCase()
      const computedStatus = getComputedStatus(totalNum, paidNum)

      const { error } = await supabase.from('invoices').insert([
        {
          invoice_number: cleanInv,
          client_name: clientName.trim(),
          client_phone: clientPhone.trim(),
          service_title: serviceTitle.trim(),
          amount: totalNum,
          paid_amount: paidNum,
          due_amount: dueNum,
          status: computedStatus,
          issued_at: issuedAt,
        },
      ])

      if (error) throw error

      setMessage(`Invoice (${cleanInv}) Saved Successfully! Due: ৳${dueNum.toLocaleString()}`)
      setMessageType('success')
      setClientName('')
      setClientPhone('')
      setServiceTitle('')
      setAmount('')
      setPaidAmount('')
      setInvoiceNumber(generateDefaultInvoiceNo())
      fetchInvoices()
    } catch (err: any) {
      setMessage('সমস্যা হয়েছে: ' + err.message)
      setMessageType('error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleShowQr = async (inv: any) => {
    const baseUrl = getBaseUrl()
    const verifyUrl = `${baseUrl}/verify-invoices?inv=${encodeURIComponent(inv.invoice_number)}`
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 260, margin: 2 })
    setQrModalData({
      invoiceNumber: inv.invoice_number,
      clientName: inv.client_name,
      qrDataUrl,
      verifyUrl,
    })
  }

  const handleOpenPdfPreview = async (inv: any) => {
    const baseUrl = getBaseUrl()
    const verifyUrl = `${baseUrl}/verify-invoices?inv=${encodeURIComponent(inv.invoice_number)}`
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 200, margin: 1 })
    setPdfInvoice({
      data: inv,
      qrDataUrl,
      verifyUrl,
    })
  }

  const handleDelete = async (id: string) => {
    if (!confirm('আপনি কি এই ইনভয়েসটি ডিলিট করতে চান?')) return
    const { error } = await supabase.from('invoices').delete().eq('id', id)
    if (!error) {
      setInvoices(invoices.filter((item) => item.id !== id))
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Authenticating Admin...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Print-only CSS */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-invoice-area,
          #printable-invoice-area * {
            visibility: visible;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printable-invoice-area {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
            padding: 20px !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Top Navbar */}
      <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
            <h1 className="text-base font-bold text-white">
              Hello Apply <span className="text-emerald-400 font-normal">| Invoice Wing</span>
            </h1>
          </div>
          <Link
            href="/admin"
            className="text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-xl border border-slate-700 transition"
          >
            &larr; Back to Admin
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full p-4 sm:p-8 space-y-8 flex-1">
        {message && (
          <div
            className={`p-4 rounded-2xl text-xs font-medium border flex items-center justify-between ${
              messageType === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : 'bg-red-500/10 border-red-500/20 text-red-400'
            }`}
          >
            <span>{message}</span>
            <button onClick={() => setMessage('')} className="font-bold">×</button>
          </div>
        )}

        {/* Create Invoice Form */}
        <div className="bg-slate-900 border border-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl">
          <h2 className="text-lg font-bold text-white mb-1">Create New Invoice</h2>
          <p className="text-xs text-slate-400 mb-6">
            Entering Total and Paid amounts auto-calculates the Due amount and displays it on the invoice and PDF.
          </p>

          <form onSubmit={handleCreateInvoice} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Invoice Number
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Client Name
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Rahim Uddin"
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Client Phone
              </label>
              <input
                type="text"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="e.g. 017XXXXXXXX"
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Service / Purpose
              </label>
              <input
                type="text"
                value={serviceTitle}
                onChange={(e) => setServiceTitle(e.target.value)}
                placeholder="e.g. India Tourist Visa"
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Total Amount (BDT)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 6000"
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Paid Amount (BDT)
              </label>
              <input
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="e.g. 2000"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Due Amount (Auto)
              </label>
              <div className="w-full px-3.5 py-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-xs font-bold text-amber-400">
                ৳{dueNum.toLocaleString()} ({getComputedStatus(totalNum, paidNum).toUpperCase()})
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Issue Date
              </label>
              <input
                type="date"
                value={issuedAt}
                onChange={(e) => setIssuedAt(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-8 rounded-xl transition text-xs disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Invoice'}
              </button>
            </div>
          </form>
        </div>

        {/* Saved Invoices Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-xl overflow-hidden">
          <div className="p-5 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white">Saved Invoices ({invoices.length})</h3>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="text-center py-12 text-xs text-slate-500">Loading invoices...</div>
            ) : invoices.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-500">এখনো কোনো ইনভয়েস তৈরি করা হয়নি।</div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950/60 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                    <th className="py-3 px-4">Invoice No</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Service</th>
                    <th className="py-3 px-4">Total</th>
                    <th className="py-3 px-4">Paid</th>
                    <th className="py-3 px-4">Due</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {invoices.map((inv) => {
                    const invTotal = Number(inv.amount) || 0
                    const invPaid = Number(inv.paid_amount) || 0
                    const invDue =
                      inv.due_amount !== undefined && inv.due_amount !== null
                        ? Number(inv.due_amount)
                        : Math.max(0, invTotal - invPaid)

                    return (
                      <tr key={inv.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-bold text-emerald-400">{inv.invoice_number}</td>
                        <td className="py-3 px-4 text-slate-200">
                          <div>{inv.client_name}</div>
                          <div className="text-[11px] text-slate-400">{inv.client_phone}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-300">{inv.service_title}</td>
                        <td className="py-3 px-4 font-semibold text-white">৳{invTotal.toLocaleString()}</td>
                        <td className="py-3 px-4 font-semibold text-emerald-400">৳{invPaid.toLocaleString()}</td>
                        <td className="py-3 px-4 font-bold text-amber-400">৳{invDue.toLocaleString()}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              inv.status === 'paid'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : inv.status === 'partial'
                                ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => handleOpenPdfPreview(inv)}
                            className="bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/20 px-3 py-1.5 rounded-lg font-medium transition"
                          >
                            PDF / Print
                          </button>
                          <button
                            onClick={() => handleShowQr(inv)}
                            className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 px-3 py-1.5 rounded-lg font-medium transition"
                          >
                            QR Code
                          </button>
                          <button
                            onClick={() => handleDelete(inv.id)}
                            className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 px-3 py-1.5 rounded-lg font-medium transition"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      {/* QR Code Modal */}
      {qrModalData && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-4">
            <h4 className="text-base font-bold text-white">{qrModalData.invoiceNumber}</h4>
            <p className="text-xs text-slate-400">Client: {qrModalData.clientName}</p>
            <div className="bg-white p-3 rounded-2xl inline-block">
              <img src={qrModalData.qrDataUrl} alt="Invoice QR" className="w-48 h-48" />
            </div>
            <p className="text-[11px] text-slate-400 break-all">{qrModalData.verifyUrl}</p>
            <div className="flex gap-2 pt-2">
              <a
                href={qrModalData.qrDataUrl}
                download={`${qrModalData.invoiceNumber}-qr.png`}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2.5 rounded-xl transition"
              >
                Download QR
              </a>
              <button
                onClick={() => setQrModalData(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold py-2.5 rounded-xl transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice PDF Modal */}
      {pdfInvoice && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden border border-slate-200">
            {/* Action Bar (hidden when printing) */}
            <div className="no-print bg-[#18392B] text-white px-6 py-3.5 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-emerald-50">
                Invoice Preview &middot; {pdfInvoice.data.invoice_number}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="bg-white text-[#18392B] hover:bg-emerald-50 text-xs font-bold px-4 py-2 rounded-lg transition"
                >
                  Download / Print PDF
                </button>
                <button
                  onClick={() => setPdfInvoice(null)}
                  className="bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3 py-2 rounded-lg transition"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable A4 Invoice Body */}
            <div id="printable-invoice-area" className="bg-[#FAFBF9] text-slate-900">
              {/* Top Bottle-Green Banner */}
              <div className="bg-[#18392B] text-white px-8 py-7 flex flex-wrap items-start justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="bg-white p-2 rounded-xl shadow-sm shrink-0">
                    <img
                      src="/hello-apply.png"
                      alt="Hello Apply"
                      className="w-11 h-11 object-contain"
                    />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-200/90">
                      Official Service Invoice
                    </p>
                    <h2 className="text-2xl font-black tracking-tight text-white mt-0.5">
                      HELLO APPLY
                    </h2>
                    <p className="text-xs text-emerald-100/80 mt-0.5">
                      Application &amp; Documentation Desk
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${
                      pdfInvoice.data.status === 'paid'
                        ? 'bg-emerald-400 text-[#18392B]'
                        : pdfInvoice.data.status === 'partial'
                        ? 'bg-sky-200 text-slate-900'
                        : 'bg-amber-300 text-slate-950'
                    }`}
                  >
                    {pdfInvoice.data.status === 'paid'
                      ? 'Paid in Full'
                      : pdfInvoice.data.status === 'partial'
                      ? 'Partially Paid'
                      : 'Due / Unpaid'}
                  </span>
                  <p className="text-base font-extrabold text-white mt-2.5">
                    #{pdfInvoice.data.invoice_number}
                  </p>
                  <p className="text-xs text-emerald-100/80">
                    Issued: {pdfInvoice.data.issued_at}
                  </p>
                </div>
              </div>

              <div className="p-8 space-y-6">
                {/* Prominent KPI Summary Strip */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Total Amount
                    </p>
                    <p className="text-lg font-extrabold text-slate-900 mt-1">
                      ৳{Number(pdfInvoice.data.amount || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Paid Amount
                    </p>
                    <p className="text-lg font-extrabold text-[#18392B] mt-1">
                      ৳{Number(pdfInvoice.data.paid_amount || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-[#18392B] text-white rounded-xl p-4 border-l-4 border-amber-400">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                      Due Balance
                    </p>
                    <p className="text-xl font-black text-amber-300 mt-1">
                      ৳{Number(
                        pdfInvoice.data.due_amount ??
                          Math.max(
                            0,
                            (Number(pdfInvoice.data.amount) || 0) -
                              (Number(pdfInvoice.data.paid_amount) || 0)
                          )
                      ).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Billed To & Reference Meta */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#18392B] mb-1.5">
                      Billed To
                    </p>
                    <p className="text-sm font-extrabold text-slate-900">
                      {pdfInvoice.data.client_name}
                    </p>
                    <p className="text-slate-600 mt-1">
                      Phone: <span className="font-semibold text-slate-800">{pdfInvoice.data.client_phone}</span>
                    </p>
                  </div>
                  <div className="bg-white p-4 rounded-xl border border-slate-200 sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#18392B] mb-1.5">
                      Invoice Reference
                    </p>
                    <p className="text-xs text-slate-700">
                      Invoice No:{' '}
                      <span className="font-bold text-slate-900">
                        {pdfInvoice.data.invoice_number}
                      </span>
                    </p>
                    <p className="text-xs text-slate-700 mt-1">
                      Issue Date:{' '}
                      <span className="font-bold text-slate-900">
                        {pdfInvoice.data.issued_at}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Service Item Table */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#18392B]/5 text-[#18392B] uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <th className="py-3.5 px-4 font-extrabold">Description / Service</th>
                        <th className="py-3.5 px-4 font-extrabold text-right">Amount (BDT)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-4 px-4 font-semibold text-slate-900">
                          {pdfInvoice.data.service_title}
                        </td>
                        <td className="py-4 px-4 text-right font-bold text-slate-900">
                          ৳{Number(pdfInvoice.data.amount || 0).toLocaleString()}
                        </td>
                      </tr>
                      <tr className="bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-600 font-medium">Paid to Date</td>
                        <td className="py-3 px-4 text-right font-bold text-[#18392B]">
                          -৳{Number(pdfInvoice.data.paid_amount || 0).toLocaleString()}
                        </td>
                      </tr>
                      <tr className="bg-[#18392B]/5">
                        <td className="py-3.5 px-4 font-extrabold text-[#18392B] uppercase tracking-wide">
                          Remaining Due
                        </td>
                        <td className="py-3.5 px-4 text-right font-black text-sm text-amber-700">
                          ৳{Number(
                            pdfInvoice.data.due_amount ??
                              Math.max(
                                0,
                                (Number(pdfInvoice.data.amount) || 0) -
                                  (Number(pdfInvoice.data.paid_amount) || 0)
                              )
                          ).toLocaleString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Footer with QR Verification */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-5 border-t border-slate-200">
                  <div className="text-[11px] text-slate-600 max-w-md space-y-1">
                    <p className="font-extrabold text-[#18392B] uppercase tracking-wider text-[10px]">
                      Verify Invoice Authenticity
                    </p>
                    <p>
                      QR কোডটি স্ক্যান করে আপনার ইনভয়েস নম্বর ও ফোন নম্বর দিয়ে এই ইনভয়েসের সত্যতা ও বকেয়া যাচাই করুন।
                    </p>
                    <p className="text-[10px] text-slate-400 break-all">{pdfInvoice.verifyUrl}</p>
                  </div>
                  <div className="bg-white border border-slate-200 p-2 rounded-xl shrink-0">
                    <img
                      src={pdfInvoice.qrDataUrl}
                      alt="Verification QR"
                      className="w-24 h-24 object-contain"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
'use client'
import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'

function VerifyInvoiceContent() {
  const searchParams = useSearchParams()
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    valid: boolean
    message: string
    invoice?: {
      invoiceNumber: string
      clientName: string
      serviceTitle: string
      amount: number
      paidAmount?: number
      dueAmount?: number
      status: string
      issuedAt: string
    }
  } | null>(null)

  useEffect(() => {
    const invParam = searchParams.get('inv')
    if (invParam) {
      setInvoiceNumber(invParam.toUpperCase())
    }
  }, [searchParams])

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setResult(null)

    try {
      const res = await fetch('/api/invoices/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceNumber, phone }),
      })
      const data = await res.json()
      setResult(data)
    } catch {
      setResult({
        valid: false,
        message: 'An error occurred while connecting to the server. Please try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-8 font-sans">
      <div className="max-w-lg mx-auto w-full my-auto">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
          <div className="text-center mb-6">
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-3">
              Hello Apply • Invoice Verification
            </span>
            <h1 className="text-xl font-bold text-white">Verify Your Invoice</h1>
            <p className="text-xs text-slate-400 mt-1">
              To verify the authenticity of your invoice, please provide your Phone Number.
            </p>
          </div>

          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Invoice Number
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. HA-2026-1234"
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 uppercase focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 017XXXXXXXX"
                required
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl transition text-xs disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify Invoice'}
            </button>
          </form>

          {result && (
            <div
              className={`mt-6 p-4 rounded-2xl border text-xs ${
                result.valid
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              <p className="font-bold text-sm mb-2">
                {result.valid ? '✓ ' : '✕ '}
                {result.message}
              </p>

              {result.valid && result.invoice && (() => {
                const totalVal = Number(result.invoice.amount || 0)
                const paidVal = Number(result.invoice.paidAmount ?? 0)
                const dueVal =
                  result.invoice.dueAmount !== undefined && result.invoice.dueAmount !== null
                    ? Number(result.invoice.dueAmount)
                    : Math.max(0, totalVal - paidVal)

                return (
                  <div className="space-y-1.5 pt-2 border-t border-emerald-500/20 text-slate-200">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Invoice No:</span>
                      <span className="font-bold text-emerald-400">{result.invoice.invoiceNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Client Name:</span>
                      <span>{result.invoice.clientName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Service:</span>
                      <span>{result.invoice.serviceTitle}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Total Amount:</span>
                      <span className="font-bold">৳{totalVal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Paid Amount:</span>
                      <span className="font-bold text-emerald-400">৳{paidVal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Due Amount:</span>
                      <span className="font-bold text-amber-400">৳{dueVal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Status:</span>
                      <span className="uppercase font-bold">{result.invoice.status}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Issue Date:</span>
                      <span>{result.invoice.issuedAt}</span>
                    </div>
                  </div>
                )
              })()}
            </div>
          )}
        </div>
      </div>

      <footer className="text-center pt-6">
        <Link href="/" className="text-xs text-slate-400 hover:text-emerald-400 transition">
          &larr; Back to Home
        </Link>
      </footer>
    </div>
  )
}

export default function VerifyInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-xs">
          Loading verification page...
        </div>
      }
    >
      <VerifyInvoiceContent />
    </Suspense>
  )
}
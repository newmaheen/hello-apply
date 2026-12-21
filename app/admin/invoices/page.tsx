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

  const [downloadingImage, setDownloadingImage] = useState(false)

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
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 600, margin: 1 })
    setPdfInvoice({
      data: inv,
      qrDataUrl,
      verifyUrl,
    })
  }

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = (err) => reject(err)
      img.src = src
    })

  const drawFittingSingleLine = (
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    startSize: number,
    minSize: number,
    fontFamily: string,
    weight = '700'
  ) => {
    let size = startSize
    ctx.font = `${weight} ${size}px ${fontFamily}`
    while (size > minSize && ctx.measureText(text).width > maxWidth) {
      size -= 1
      ctx.font = `${weight} ${size}px ${fontFamily}`
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(x - 2, y - size - 6, maxWidth + 4, size + 18)
    ctx.clip()
    ctx.fillText(text, x, y)
    ctx.restore()
  }

  const handleDownloadImage = async () => {
    if (!pdfInvoice) return
    setDownloadingImage(true)

    try {
      const inv = pdfInvoice.data
      const total = Number(inv.amount || 0)
      const paid = Number(inv.paid_amount || 0)
      const due = Number(inv.due_amount ?? Math.max(0, total - paid))

      if (typeof document !== 'undefined' && 'fonts' in document) {
        await Promise.allSettled([
          document.fonts.load('400 24px "Tiro Bangla"'),
          document.fonts.load('900 44px "Geist"'),
        ])
        await document.fonts.ready
      }

      const enFont = '"Geist", system-ui, -apple-system, sans-serif'
      const bnFont = '"Tiro Bangla", "Noto Sans Bengali", sans-serif'

      const width = 900
      const height = 1220
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)

      const [logoImg, qrImg] = await Promise.all([
        loadImage('/hello-apply.png').catch(() => null),
        loadImage(pdfInvoice.qrDataUrl).catch(() => null),
      ])

      // Watermark (center)
      ctx.save()
      ctx.translate(width / 2, height / 2 + 40)
      ctx.rotate((-12 * Math.PI) / 180)
      ctx.globalAlpha = 0.06
      if (logoImg) {
        ctx.drawImage(logoImg, -150, -190, 300, 300)
      }
      ctx.fillStyle = '#18392B'
      ctx.font = `900 68px ${enFont}`
      ctx.textAlign = 'center'
      ctx.fillText('HELLO APPLY', 0, 175)
      ctx.restore()

      // Header
      if (logoImg) {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#cbd5e1'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.roundRect(48, 44, 116, 116, 20)
        ctx.fill()
        ctx.stroke()
        ctx.drawImage(logoImg, 58, 54, 96, 96)
      }

      ctx.fillStyle = '#18392B'
      ctx.font = `900 44px ${enFont}`
      ctx.textAlign = 'left'
      ctx.fillText('HELLO APPLY', 188, 98)

      ctx.fillStyle = '#64748b'
      ctx.font = `600 20px ${enFont}`
      ctx.fillText('Official Service Invoice', 188, 134)

      const statusText =
        inv.status === 'paid'
          ? 'PAID'
          : inv.status === 'partial'
          ? 'PARTIALLY PAID'
          : 'UNPAID / DUE'
      ctx.fillStyle = inv.status === 'paid' ? '#dcfce7' : '#fef3c7'
      ctx.beginPath()
      ctx.roundRect(width - 210, 46, 162, 42, 999)
      ctx.fill()

      ctx.fillStyle = inv.status === 'paid' ? '#166534' : '#92400e'
      ctx.font = `800 18px ${enFont}`
      ctx.textAlign = 'center'
      ctx.fillText(statusText, width - 129, 73)

      ctx.fillStyle = '#0f172a'
      ctx.font = `700 22px ${enFont}`
      ctx.textAlign = 'right'
      ctx.fillText(`Invoice #${inv.invoice_number}`, width - 48, 124)

      ctx.fillStyle = '#64748b'
      ctx.font = `500 18px ${enFont}`
      ctx.fillText(`Issue Date: ${inv.issued_at || ''}`, width - 48, 154)

      // Divider
      ctx.strokeStyle = '#18392B'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(48, 192)
      ctx.lineTo(width - 48, 192)
      ctx.stroke()

      // Service / Product card
      ctx.fillStyle = '#f8fafc'
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(48, 224, width - 96, 150, 24)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#18392B'
      ctx.font = `800 16px ${enFont}`
      ctx.textAlign = 'left'
      ctx.fillText('SERVICE / PRODUCT', 80, 270)

      ctx.fillStyle = '#0f172a'
      drawFittingSingleLine(
        ctx,
        String(inv.service_title || ''),
        80,
        330,
        width - 160,
        36,
        24,
        enFont,
        '900'
      )

      // 3 Money cards
      const cardGap = 24
      const cardW = (width - 96 - cardGap * 2) / 3
      const cardY = 406
      const cardH = 165

      // Total
      ctx.fillStyle = '#ffffff'
      ctx.strokeStyle = '#cbd5e1'
      ctx.beginPath()
      ctx.roundRect(48, cardY, cardW, cardH, 24)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#64748b'
      ctx.font = `700 16px ${enFont}`
      ctx.textAlign = 'center'
      ctx.fillText('TOTAL AMOUNT', 48 + cardW / 2, cardY + 52)
      ctx.fillStyle = '#0f172a'
      ctx.font = `900 44px ${enFont}`
      ctx.fillText(`৳${total.toLocaleString()}`, 48 + cardW / 2, cardY + 118)

      // Paid
      const x2 = 48 + cardW + cardGap
      ctx.fillStyle = '#f0fdf4'
      ctx.strokeStyle = '#86efac'
      ctx.beginPath()
      ctx.roundRect(x2, cardY, cardW, cardH, 24)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#15803d'
      ctx.font = `700 16px ${enFont}`
      ctx.fillText('PAID AMOUNT', x2 + cardW / 2, cardY + 52)
      ctx.fillStyle = '#166534'
      ctx.font = `900 44px ${enFont}`
      ctx.fillText(`৳${paid.toLocaleString()}`, x2 + cardW / 2, cardY + 118)

      // Due
      const x3 = x2 + cardW + cardGap
      ctx.fillStyle = '#18392B'
      ctx.strokeStyle = '#18392B'
      ctx.beginPath()
      ctx.roundRect(x3, cardY, cardW, cardH, 24)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#bbf7d0'
      ctx.font = `700 16px ${enFont}`
      ctx.fillText('DUE AMOUNT', x3 + cardW / 2, cardY + 52)
      ctx.fillStyle = '#fde047'
      ctx.font = `900 44px ${enFont}`
      ctx.fillText(`৳${due.toLocaleString()}`, x3 + cardW / 2, cardY + 118)

      // Client card
      ctx.fillStyle = '#f8fafc'
      ctx.strokeStyle = '#e2e8f0'
      ctx.beginPath()
      ctx.roundRect(48, 604, width - 96, 126, 24)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#94a3b8'
      ctx.font = `700 15px ${enFont}`
      ctx.textAlign = 'left'
      ctx.fillText('BILLED TO', 80, 648)
      ctx.fillStyle = '#0f172a'
      ctx.font = `800 28px ${enFont}`
      ctx.fillText(String(inv.client_name || ''), 80, 694)

      ctx.fillStyle = '#94a3b8'
      ctx.font = `700 15px ${enFont}`
      ctx.textAlign = 'right'
      ctx.fillText('PHONE NUMBER', width - 80, 648)
      ctx.fillStyle = '#0f172a'
      ctx.font = `700 24px ${enFont}`
      ctx.fillText(String(inv.client_phone || ''), width - 80, 694)

      // Footer divider
      ctx.strokeStyle = '#e2e8f0'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(48, 768)
      ctx.lineTo(width - 48, 768)
      ctx.stroke()

      // Left verification text (strictly before QR box at x = width - 252)
      const textMaxW = width - 324
      ctx.fillStyle = '#18392B'
      ctx.font = `800 18px ${enFont}`
      ctx.textAlign = 'left'
      ctx.fillText('VERIFY INVOICE AUTHENTICITY', 48, 818)

      ctx.fillStyle = '#0f172a'
      drawFittingSingleLine(
        ctx,
        'QR কোডটি স্ক্যান করে আপনার ইনভয়েসের সত্যতা যাচাই করুন।',
        48,
        864,
        textMaxW,
        24,
        15,
        bnFont,
        '400'
      )

      ctx.fillStyle = '#64748b'
      drawFittingSingleLine(
        ctx,
        'ইনভয়েস নম্বর ও ফোন নম্বর দিয়ে বকেয়া এবং স্ট্যাটাস যাচাই করা যাবে।',
        48,
        904,
        textMaxW,
        18,
        12,
        bnFont,
        '400'
      )

      ctx.fillStyle = '#94a3b8'
      drawFittingSingleLine(
        ctx,
        String(pdfInvoice.verifyUrl || ''),
        48,
        942,
        textMaxW,
        15,
        12,
        enFont,
        '500'
      )

      if (qrImg) {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#cbd5e1'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.roundRect(width - 252, 796, 204, 204, 20)
        ctx.fill()
        ctx.stroke()
        ctx.drawImage(qrImg, width - 240, 808, 180, 180)
      }

      // Bottom footer
      ctx.strokeStyle = '#cbd5e1'
      ctx.setLineDash([8, 8])
      ctx.beginPath()
      ctx.moveTo(48, 1085)
      ctx.lineTo(width - 48, 1085)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = '#475569'
      ctx.font = `600 20px ${enFont}`
      ctx.textAlign = 'center'
      ctx.fillText('System-generated invoice; no signature required.', width / 2, 1140)

      const link = document.createElement('a')
      link.href = canvas.toDataURL('image/png')
      link.download = `${inv.invoice_number}-invoice.png`
      link.click()
    } catch (err) {
      console.error('Image export error:', err)
    } finally {
      setDownloadingImage(false)
    }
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
        .font-bangla {
          font-family: var(--font-tiro-bangla), "Tiro Bangla", sans-serif;
        }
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
          #printable-invoice-area .print-logo-box {
            width: 2.2in !important;
            height: 2.2in !important;
            padding: 8px !important;
          }
          #printable-invoice-area .print-logo-img {
            width: 100% !important;
            height: 100% !important;
          }
          #printable-invoice-area .invoice-watermark {
            opacity: 0.06 !important;
          }
          #printable-invoice-area .print-qr-row {
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            text-align: center !important;
          }
          #printable-invoice-area .print-qr-box {
            width: 3in !important;
            height: 3in !important;
            margin: 12px auto 0 !important;
            padding: 10px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
          }
          #printable-invoice-area .print-qr-img {
            width: 100% !important;
            height: 100% !important;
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
            <span className="font-bangla">{message}</span>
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
              <div className="text-center py-12 text-xs text-slate-500 font-bangla">এখনো কোনো ইনভয়েস তৈরি করা হয়নি।</div>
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
        <div className="fixed inset-0 bg-black/80 flex items-start justify-center p-4 pt-6 pb-10 z-50 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200">
            {/* Always-Visible Sticky Action Bar (hidden when printing) */}
            <div className="no-print sticky top-0 z-10 bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-700">
              <span className="text-xs font-semibold text-slate-200 truncate">
                Invoice Preview ({pdfInvoice.data.invoice_number})
              </span>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={handleDownloadImage}
                  disabled={downloadingImage}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold px-3.5 py-2 rounded-lg transition disabled:opacity-50"
                >
                  {downloadingImage ? 'Saving...' : 'Download Image'}
                </button>
                <button
                  onClick={() => window.print()}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition"
                >
                  Download / Print PDF
                </button>
                <button
                  onClick={() => setPdfInvoice(null)}
                  className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold px-3 py-2 rounded-lg transition"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Invoice Body */}
            <div
              id="printable-invoice-area"
              className="relative overflow-hidden p-6 sm:p-8 bg-white text-slate-900"
            >
              {/* Large Hello Apply Logo + Text Watermark */}
              <div className="invoice-watermark pointer-events-none select-none absolute inset-0 flex flex-col items-center justify-center opacity-[0.06] z-0 -rotate-12">
                <img
                  src="/hello-apply.png"
                  alt=""
                  aria-hidden="true"
                  className="w-72 h-72 object-contain"
                />
                <p className="text-5xl sm:text-6xl font-black tracking-[0.18em] text-[#18392B] mt-2 uppercase">
                  HELLO APPLY
                </p>
              </div>

              {/* Foreground Invoice Content */}
              <div className="relative z-10 space-y-5">
                {/* Header */}
                <div className="flex justify-between items-start gap-4 border-b-2 border-[#18392B] pb-5">
                  <div className="flex items-center gap-4">
                    <div className="print-logo-box bg-white rounded-2xl border border-slate-200 p-2 shrink-0">
                      <img
                        src="/hello-apply.png"
                        alt="Hello Apply"
                        className="print-logo-img w-16 h-16 object-contain"
                      />
                    </div>
                    <div>
                      <h2 className="text-3xl font-black tracking-tight text-[#18392B]">
                        HELLO APPLY
                      </h2>
                      <p className="text-xs font-semibold text-slate-500 mt-1">
                        Official Service Invoice
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                        pdfInvoice.data.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : pdfInvoice.data.status === 'partial'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {pdfInvoice.data.status === 'paid'
                        ? 'PAID'
                        : pdfInvoice.data.status === 'partial'
                        ? 'PARTIALLY PAID'
                        : 'UNPAID / DUE'}
                    </span>
                    <p className="text-sm font-bold text-slate-900 mt-2">
                      Invoice #{pdfInvoice.data.invoice_number}
                    </p>
                    <p className="text-xs text-slate-500">Issue Date: {pdfInvoice.data.issued_at}</p>
                  </div>
                </div>

                {/* Big Product / Service Card */}
                <div className="bg-slate-50/90 border-2 border-[#18392B]/20 rounded-2xl p-5">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#18392B]">
                    Service / Product
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                    {pdfInvoice.data.service_title}
                  </p>
                </div>

                {/* Big Money Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white/95 border-2 border-slate-200 rounded-2xl p-4 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Total Amount
                    </p>
                    <p className="text-2xl font-black text-slate-900 mt-1">
                      ৳{Number(pdfInvoice.data.amount || 0).toLocaleString()}
                    </p>
                  </div>

                  <div className="bg-emerald-50/95 border-2 border-emerald-200 rounded-2xl p-4 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Paid Amount
                    </p>
                    <p className="text-2xl font-black text-emerald-800 mt-1">
                      ৳{Number(pdfInvoice.data.paid_amount || 0).toLocaleString()}
                    </p>
                  </div>

                  <div className="bg-[#18392B] text-white border-2 border-[#18392B] rounded-2xl p-4 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                      Due Amount
                    </p>
                    <p className="text-2xl font-black text-amber-300 mt-1">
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

                {/* Billed To Card */}
                <div className="bg-slate-50/90 border border-slate-200 rounded-2xl p-4 flex flex-wrap justify-between gap-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Billed To
                    </p>
                    <p className="text-base font-extrabold text-slate-900">
                      {pdfInvoice.data.client_name}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Phone Number
                    </p>
                    <p className="text-sm font-bold text-slate-800">
                      {pdfInvoice.data.client_phone}
                    </p>
                  </div>
                </div>

                {/* Footer with QR Verification */}
                <div className="print-qr-row flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 pt-5 border-t border-slate-200">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-xs font-black uppercase tracking-wider text-[#18392B]">
                      Verify Invoice Authenticity
                    </p>
                    <p className="font-bangla text-sm sm:text-base font-bold text-slate-900 leading-snug whitespace-nowrap">
                      QR কোডটি স্ক্যান করে আপনার ইনভয়েসের সত্যতা যাচাই করুন।
                    </p>
                    <p className="font-bangla text-xs text-slate-500">
                      ইনভয়েস নম্বর ও ফোন নম্বর দিয়ে বকেয়া এবং স্ট্যাটাস যাচাই করা যাবে।
                    </p>
                    <p className="text-[11px] text-slate-400 break-all">{pdfInvoice.verifyUrl}</p>
                  </div>
                  <div className="print-qr-box text-center shrink-0 bg-white border-2 border-slate-200 p-2 rounded-2xl">
                    <img
                      src={pdfInvoice.qrDataUrl}
                      alt="Verification QR"
                      className="print-qr-img w-32 h-32 object-contain"
                    />
                  </div>
                </div>

                {/* System-Generated Footer */}
                <div className="pt-3 border-t border-dashed border-slate-300 text-center">
                  <p className="text-[11px] font-semibold text-slate-600">
                    System-generated invoice; no signature required.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
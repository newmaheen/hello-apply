import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.slice(-11)
}

export async function POST(req: NextRequest) {
  try {
    const { invoiceNumber, phone } = await req.json()

    if (!invoiceNumber || !phone) {
      return NextResponse.json(
        { valid: false, message: 'ইনভয়েস নম্বর এবং ফোন নম্বর দিন।' },
        { status: 400 }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

    const supabase = createClient(supabaseUrl, supabaseKey)

    const cleanInvoiceNo = String(invoiceNumber).trim().toUpperCase()
    const inputPhoneNorm = normalizePhone(String(phone))

    const { data, error } = await supabase
      .from('invoices')
      .select('invoice_number, client_name, client_phone, service_title, amount, paid_amount, due_amount, status, issued_at')
      .eq('invoice_number', cleanInvoiceNo)
      .maybeSingle()

    if (error || !data) {
      return NextResponse.json(
        { valid: false, message: 'এই ইনভয়েস নম্বরটি পাওয়া যায়নি। ইনভয়েসটি বৈধ নয়।' },
        { status: 404 }
      )
    }

    const dbPhoneNorm = normalizePhone(data.client_phone || '')
    if (!dbPhoneNorm || dbPhoneNorm !== inputPhoneNorm) {
      return NextResponse.json(
        { valid: false, message: 'ফোন নম্বর ইনভয়েসের রেকর্ডের সাথে মেলেনি।' },
        { status: 401 }
      )
    }

    const totalAmount = Number(data.amount) || 0
    const paidAmount = Number(data.paid_amount) || 0
    const dueAmount =
      data.due_amount !== undefined && data.due_amount !== null
        ? Number(data.due_amount)
        : Math.max(0, totalAmount - paidAmount)

    return NextResponse.json({
      valid: true,
      message: 'ইনভয়েসটি জেনুইন এবং যাচাইকৃত।',
      invoice: {
        invoiceNumber: data.invoice_number,
        clientName: data.client_name,
        serviceTitle: data.service_title,
        amount: totalAmount,
        paidAmount,
        dueAmount,
        status: data.status,
        issuedAt: data.issued_at,
      },
    })
  } catch {
    return NextResponse.json(
      { valid: false, message: 'যাচাই করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।' },
      { status: 500 }
    )
  }
}
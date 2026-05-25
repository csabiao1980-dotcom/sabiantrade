'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { useParams, useRouter } from 'next/navigation'

interface Product {
  id: string
  name: string
  sku: string | null
  category: string | null
  unit: string
  price_suggested: number | null
  barcode: string | null
}

interface StockEntry {
  id: string
  product_name: string
  product_sku: string | null
  qty_shelf: number
  qty_storage: number
  price_found: number | null
  expiry_date: string | null
  counted_at: string
}

interface FormState {
  qty_shelf: number
  qty_storage: number
  price_found: string
  expiry_date: string
  notes: string
}

const EMPTY_FORM: FormState = {
  qty_shelf: 0,
  qty_storage: 0,
  price_found: '',
  expiry_date: '',
  notes: '',
}

export default function EstoquePage() {
  const params = useParams()
  const router = useRouter()
  const visitId = params.id as string
  const supabase = createClient()

  const [pdvName, setPdvName] = useState('')
  const [pdvId, setPdvId] = useState('')
  const [scanning, setScanning] = useState(false)
  const [foundProduct, setFoundProduct] = useState<Product | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [lastBarcode, setLastBarcode] = useState('')
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [entries, setEntries] = useState<StockEntry[]>([])
  const [manualBarcode, setManualBarcode] = useState('')
  const [inputMode, setInputMode] = useState<'camera' | 'manual'>('camera')
  const [cameraError, setCameraError] = useState('')

  const scannerRef = useRef<any>(null)
  const scannerDivId = 'qr-reader'

  useEffect(() => {
    loadVisit()
    return () => stopScanner()
  }, [visitId])

  async function loadVisit() {
    const { data } = await supabase
      .from('visits')
      .select('pdv_id, pdvs(name)')
      .eq('id', visitId)
      .single()
    if (data) {
      setPdvId(data.pdv_id)
      setPdvName((data.pdvs as any)?.name ?? '')
      loadEntries(data.pdv_id)
    }
  }

  async function loadEntries(pid: string) {
    const { data } = await supabase
      .from('stock_counts')
      .select('id, qty_shelf, qty_storage, price_found, expiry_date, counted_at, products(name, sku)')
      .eq('visit_id', visitId)
      .order('counted_at', { ascending: false })
    setEntries((data ?? []).map((e: any) => ({
      id: e.id,
      product_name: e.products?.name ?? '—',
      product_sku: e.products?.sku ?? null,
      qty_shelf: e.qty_shelf,
      qty_storage: e.qty_storage,
      price_found: e.price_found,
      expiry_date: e.expiry_date,
      counted_at: e.counted_at,
    })))
  }

  async function startScanner() {
    setCameraError('')
    setScanning(true)
    setFoundProduct(null)
    setNotFound(false)
    setLastBarcode('')

    // Dynamic import to avoid SSR issues
    try {
      const { Html5Qrcode } = await import('html5-qrcode')
      scannerRef.current = new Html5Qrcode(scannerDivId)

      const devices = await Html5Qrcode.getCameras()
      if (!devices || devices.length === 0) {
        setCameraError('Nenhuma câmera encontrada no dispositivo.')
        setScanning(false)
        return
      }

      // Prefer rear camera
      const rearCamera = devices.find(d =>
        d.label.toLowerCase().includes('back') ||
        d.label.toLowerCase().includes('rear') ||
        d.label.toLowerCase().includes('traseira') ||
        d.label.toLowerCase().includes('environment')
      ) ?? devices[devices.length - 1]

      await scannerRef.current.start(
        rearCamera.id,
        {
          fps: 10,
          qrbox: { width: 280, height: 140 },
          aspectRatio: 1.7,
          formatsToSupport: [
            0,  // QR_CODE
            1,  // AZTEC
            2,  // CODABAR
            3,  // CODE_39
            4,  // CODE_93
            5,  // CODE_128
            6,  // DATA_MATRIX
            8,  // EAN_8
            9,  // EAN_13
            10, // ITF
            11, // MAXICODE
            12, // PDF_417
            13, // RSS_14
            14, // RSS_EXPANDED
            15, // UPC_A
            16, // UPC_E
          ],
        },
        (decodedText: string) => handleBarcode(decodedText),
        undefined
      )
    } catch (err: any) {
      console.error(err)
      if (err?.message?.includes('permission') || err?.message?.includes('Permission')) {
        setCameraError('Permissão de câmera negada. Permita o acesso nas configurações do navegador.')
      } else {
        setCameraError('Não foi possível iniciar a câmera. Tente o modo manual.')
      }
      setScanning(false)
    }
  }

  async function stopScanner() {
    if (scannerRef.current) {
      try { await scannerRef.current.stop() } catch {}
      try { scannerRef.current.clear() } catch {}
      scannerRef.current = null
    }
  }

  const handleBarcode = useCallback(async (barcode: string) => {
    if (barcode === lastBarcode) return
    setLastBarcode(barcode)
    await stopScanner()
    setScanning(false)
    await lookupProduct(barcode)
  }, [lastBarcode])

  async function lookupProduct(barcode: string) {
    setFoundProduct(null)
    setNotFound(false)
    setForm(EMPTY_FORM)

    const { data } = await supabase
      .from('products')
      .select('id, name, sku, category, unit, price_suggested, barcode')
      .eq('barcode', barcode)
      .maybeSingle()

    if (data) {
      setFoundProduct(data)
      setForm(f => ({ ...f, price_found: data.price_suggested?.toString() ?? '' }))
    } else {
      setNotFound(true)
    }
  }

  async function handleManualLookup() {
    if (!manualBarcode.trim()) return
    await lookupProduct(manualBarcode.trim())
    setLastBarcode(manualBarcode.trim())
  }

  async function saveEntry() {
    if (!foundProduct || !pdvId) return
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()

    await supabase.from('stock_counts').insert({
      visit_id:    visitId,
      pdv_id:      pdvId,
      product_id:  foundProduct.id,
      counted_by:  user?.id ?? null,
      qty_shelf:   form.qty_shelf,
      qty_storage: form.qty_storage,
      price_found: form.price_found ? parseFloat(form.price_found) : null,
      expiry_date: form.expiry_date || null,
      notes:       form.notes || null,
      barcode_used: lastBarcode,
    })

    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    setFoundProduct(null)
    setNotFound(false)
    setLastBarcode('')
    setManualBarcode('')
    setForm(EMPTY_FORM)
    loadEntries(pdvId)
  }

  function resetScan() {
    setFoundProduct(null)
    setNotFound(false)
    setLastBarcode('')
    setManualBarcode('')
    setForm(EMPTY_FORM)
  }

  const fmtCurrency = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const fmtTime = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="space-y-4 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={() => { stopScanner(); router.back() }}
          className="text-gray-400 hover:text-gray-600 text-xl transition-colors">←</button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Contagem de Estoque</h1>
          <p className="text-sm text-gray-500">{pdvName}</p>
        </div>
      </div>

      {/* Saved toast */}
      {saved && (
        <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl px-4 py-3 text-sm font-medium text-center animate-pulse">
          ✅ Contagem salva com sucesso!
        </div>
      )}

      {/* Mode selector */}
      {!foundProduct && !notFound && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="flex border-b border-gray-100">
            <button onClick={() => setInputMode('camera')}
              className={`flex-1 py-3 text-sm font-medium transition-colors ${inputMode === 'camera' ? 'bg-orange-500 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
              📷 Câmera
            </button>
            <button onClick={() => { stopScanner(); setScanning(false); setInputMode('manual') }}
              className={`flex-1 py-3 text-sm font-medium transition-colors ${inputMode === 'manual' ? 'bg-orange-500 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
              ⌨️ Manual
            </button>
          </div>

          {/* Camera mode */}
          {inputMode === 'camera' && (
            <div className="p-4">
              {/* Scanner viewport */}
              <div
                id={scannerDivId}
                className={`w-full rounded-xl overflow-hidden bg-gray-900 ${scanning ? 'min-h-[220px]' : 'hidden'}`}
              />

              {!scanning && (
                <div className="text-center py-8">
                  <p className="text-5xl mb-4">📷</p>
                  <p className="text-sm text-gray-600 mb-1 font-medium">Aponte a câmera para o código de barras</p>
                  <p className="text-xs text-gray-400 mb-5">Suporta EAN-13, EAN-8, Code 128, QR Code e outros</p>
                  <button onClick={startScanner}
                    className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-3 rounded-xl text-sm font-semibold transition-colors w-full">
                    Iniciar Scanner
                  </button>
                </div>
              )}

              {scanning && (
                <div className="mt-3 text-center">
                  <p className="text-xs text-gray-500 mb-2">Aponte para o código de barras do produto...</p>
                  <button onClick={() => { stopScanner(); setScanning(false) }}
                    className="text-sm text-red-500 hover:text-red-600 font-medium">
                    Cancelar
                  </button>
                </div>
              )}

              {cameraError && (
                <div className="mt-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">
                  {cameraError}
                </div>
              )}
            </div>
          )}

          {/* Manual mode */}
          {inputMode === 'manual' && (
            <div className="p-4">
              <p className="text-sm text-gray-600 mb-3">Digite o código de barras do produto:</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="Ex: 7898730900089"
                  value={manualBarcode}
                  onChange={e => setManualBarcode(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleManualLookup()}
                  className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  autoFocus
                />
                <button onClick={handleManualLookup}
                  disabled={!manualBarcode.trim()}
                  className="bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors">
                  Buscar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Product not found */}
      {notFound && (
        <div className="bg-white rounded-2xl border border-red-200 p-5 text-center">
          <p className="text-3xl mb-2">🔍</p>
          <p className="font-medium text-gray-900 mb-1">Produto não encontrado</p>
          <p className="text-xs text-gray-400 mb-1">Código: <span className="font-mono">{lastBarcode}</span></p>
          <p className="text-xs text-gray-400 mb-4">Este código não está cadastrado no sistema.</p>
          <button onClick={resetScan}
            className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors">
            Escanear outro produto
          </button>
        </div>
      )}

      {/* Product found — fill quantities */}
      {foundProduct && (
        <div className="bg-white rounded-2xl border border-orange-200 overflow-hidden">
          {/* Product header */}
          <div className="bg-orange-50 px-5 py-4 border-b border-orange-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-orange-500 font-medium mb-0.5">✅ Produto encontrado</p>
                <p className="font-semibold text-gray-900 leading-tight">{foundProduct.name}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  SKU {foundProduct.sku ?? '—'} · {foundProduct.category ?? '—'} · {foundProduct.unit}
                </p>
                <p className="text-xs text-gray-400 mt-0.5 font-mono">{lastBarcode}</p>
              </div>
              {foundProduct.price_suggested && (
                <div className="text-right shrink-0">
                  <p className="text-xs text-gray-400">Preço sugerido</p>
                  <p className="text-sm font-bold text-orange-600">{fmtCurrency(foundProduct.price_suggested)}</p>
                </div>
              )}
            </div>
          </div>

          {/* Form */}
          <div className="p-5 space-y-4">
            {/* Quantities */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  📦 Qtd na Gôndola
                </label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setForm(f => ({ ...f, qty_shelf: Math.max(0, f.qty_shelf - 1) }))}
                    className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-lg flex items-center justify-center transition-colors">
                    −
                  </button>
                  <input
                    type="number" min={0}
                    value={form.qty_shelf}
                    onChange={e => setForm(f => ({ ...f, qty_shelf: Math.max(0, parseInt(e.target.value) || 0) }))}
                    className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-orange-300 font-semibold"
                  />
                  <button
                    onClick={() => setForm(f => ({ ...f, qty_shelf: f.qty_shelf + 1 }))}
                    className="w-8 h-8 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-600 font-bold text-lg flex items-center justify-center transition-colors">
                    +
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  🏭 Qtd no Depósito
                </label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setForm(f => ({ ...f, qty_storage: Math.max(0, f.qty_storage - 1) }))}
                    className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-lg flex items-center justify-center transition-colors">
                    −
                  </button>
                  <input
                    type="number" min={0}
                    value={form.qty_storage}
                    onChange={e => setForm(f => ({ ...f, qty_storage: Math.max(0, parseInt(e.target.value) || 0) }))}
                    className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-orange-300 font-semibold"
                  />
                  <button
                    onClick={() => setForm(f => ({ ...f, qty_storage: f.qty_storage + 1 }))}
                    className="w-8 h-8 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-600 font-bold text-lg flex items-center justify-center transition-colors">
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Total visual */}
            <div className="bg-gray-50 rounded-xl px-4 py-3 flex items-center justify-between">
              <span className="text-sm text-gray-500">Total em estoque</span>
              <span className="text-xl font-bold text-gray-900">
                {form.qty_shelf + form.qty_storage} {foundProduct.unit}
              </span>
            </div>

            {/* Price and expiry */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  🏷️ Preço na etiqueta (R$)
                </label>
                <input
                  type="number" step="0.01" min={0}
                  placeholder="0,00"
                  value={form.price_found}
                  onChange={e => setForm(f => ({ ...f, price_found: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  📅 Validade (PEPS)
                </label>
                <input
                  type="date"
                  value={form.expiry_date}
                  onChange={e => setForm(f => ({ ...f, expiry_date: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Observações</label>
              <textarea
                rows={2}
                placeholder="Ex: produto sem etiqueta, gôndola desorganizada..."
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button onClick={resetScan}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
              <button onClick={saveEntry} disabled={saving}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors">
                {saving ? 'Salvando...' : '✓ Salvar contagem'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scan next button (when not scanning and no product) */}
      {!foundProduct && !notFound && !scanning && entries.length > 0 && (
        <div className="text-center">
          <button
            onClick={() => { setInputMode('camera'); startScanner() }}
            className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-3 rounded-xl text-sm font-semibold transition-colors">
            📷 Escanear próximo produto
          </button>
        </div>
      )}

      {/* Session log */}
      {entries.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">Contagens desta visita</h3>
            <span className="text-xs text-gray-400">{entries.length} produto{entries.length !== 1 ? 's' : ''}</span>
          </div>
          <div className="divide-y divide-gray-50">
            {entries.map(e => (
              <div key={e.id} className="px-5 py-3 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center text-base shrink-0">📦</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 leading-tight truncate">{e.product_name}</p>
                  <p className="text-xs text-gray-400">{e.product_sku ?? ''}</p>
                  <div className="flex gap-3 mt-1 flex-wrap">
                    <span className="text-xs text-blue-600 font-medium">🏪 Gôndola: {e.qty_shelf}</span>
                    <span className="text-xs text-gray-500">🏭 Depósito: {e.qty_storage}</span>
                    {e.price_found && <span className="text-xs text-green-600">🏷️ {fmtCurrency(e.price_found)}</span>}
                    {e.expiry_date && <span className="text-xs text-orange-500">📅 Val: {new Date(e.expiry_date + 'T12:00:00').toLocaleDateString('pt-BR')}</span>}
                  </div>
                </div>
                <span className="text-xs text-gray-300 shrink-0">{fmtTime(e.counted_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state — first scan */}
      {entries.length === 0 && !foundProduct && !notFound && !scanning && (
        <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-gray-400">
          <p className="text-4xl mb-3">🔖</p>
          <p className="font-medium text-gray-600">Nenhum produto contado ainda</p>
          <p className="text-sm mt-1">Escaneie o código de barras para começar</p>
        </div>
      )}
    </div>
  )
}

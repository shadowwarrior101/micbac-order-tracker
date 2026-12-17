import { supabase, factorySupabase } from './supabase'

// Private bucket: files are only reachable through signed URLs (see the order_documents migration).
const BUCKET = 'order-documents'
const SIGNED_URL_SECONDS = 60 * 10

export const ORDER_DOC_TYPES = [
  { value: 'po', label: 'PO' },
  { value: 'sales_contract', label: 'Sales contract' },
  { value: 'other', label: 'Other' },
]

export const MAX_ORDER_DOC_BYTES = 20 * 1024 * 1024

// The factory (anon) has a column grant without created_by, so it must ask for the narrower list.
const PUBLIC_COLUMNS = 'id, order_id, doc_type, file_name, storage_path, created_at'

export async function getOrderDocuments(orderId, { factoryView = false } = {}) {
  const { data, error } = await (factoryView ? factorySupabase : supabase)
    .from('order_documents')
    .select(factoryView ? PUBLIC_COLUMNS : `${PUBLIC_COLUMNS}, created_by`)
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// Path is generated, never the user's file name, so odd characters can't break the storage key;
// the original name is kept in file_name for display and download.
export async function uploadOrderDocument(orderId, docType, file) {
  if (file.size > MAX_ORDER_DOC_BYTES) throw new Error(`${file.name} is larger than 20 MB.`)
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'bin'
  const path = `${orderId}/${docType}-${crypto.randomUUID()}.${ext}`
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || undefined })
  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('order_documents')
    .insert({ order_id: orderId, doc_type: docType, file_name: file.name, storage_path: path })
    .select()
    .single()
  if (error) {
    // Don't leave an orphaned file behind if the row couldn't be recorded.
    await supabase.storage.from(BUCKET).remove([path])
    throw error
  }
  return data
}

// The tab is opened before the await: browsers (Safari especially) block window.open calls that
// aren't directly inside the click handler.
export async function openOrderDocument(doc, { factoryView = false } = {}) {
  const win = window.open('', '_blank')
  try {
    const { data, error } = await (factoryView ? factorySupabase : supabase).storage
      .from(BUCKET)
      .createSignedUrl(doc.storage_path, SIGNED_URL_SECONDS)
    if (error) throw error
    if (win) {
      win.opener = null
      win.location.href = data.signedUrl
    } else {
      window.location.href = data.signedUrl
    }
  } catch (err) {
    win?.close()
    throw err
  }
}

export async function deleteOrderDocument(doc) {
  const { error: rowError } = await supabase.from('order_documents').delete().eq('id', doc.id)
  if (rowError) throw rowError
  const { error } = await supabase.storage.from(BUCKET).remove([doc.storage_path])
  if (error) console.error('Attachment row deleted but file removal failed:', error)
}

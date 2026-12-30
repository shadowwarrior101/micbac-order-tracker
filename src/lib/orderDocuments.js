import { supabase, factorySupabase } from './supabase'

// Private bucket: files are only reachable through signed URLs (see the order_documents migration).
const BUCKET = 'order-documents'
const SIGNED_URL_SECONDS = 60 * 10

export const LABEL_DOC_TYPE = 'label'

export const ORDER_DOC_TYPES = [
  { value: LABEL_DOC_TYPE, label: 'Label' },
  { value: 'po', label: 'PO' },
  { value: 'sales_contract', label: 'Sales contract' },
  { value: 'other', label: 'Other' },
]

// Labels have their own field in the order form and their own section on the factory card.
export const LABEL_DOC_TYPES = ORDER_DOC_TYPES.filter((t) => t.value === LABEL_DOC_TYPE)
export const GENERAL_DOC_TYPES = ORDER_DOC_TYPES.filter((t) => t.value !== LABEL_DOC_TYPE)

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

const RETRY_DELAYS_MS = [1000, 3000]

// Retries only when no answer came back (dropped connection); a refusal by the server is final.
async function uploadWithRetry(path, blob) {
  for (let attempt = 0; ; attempt++) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type })
    if (!error) return
    // An earlier try got through and only its answer was lost. Paths are unique, so it's this file.
    if (attempt > 0 && String(error.statusCode) === '409') return
    if (error.statusCode || error.status) throw error
    if (attempt === RETRY_DELAYS_MS.length) {
      throw new Error('the connection dropped during the upload. Check the internet and try again.')
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]))
  }
}

// Path is generated, never the user's file name, so odd characters can't break the storage key;
// the original name is kept in file_name for display and download.
export async function uploadOrderDocument(orderId, docType, file) {
  if (file.size > MAX_ORDER_DOC_BYTES) throw new Error(`${file.name} is larger than 20 MB.`)
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'bin'
  const path = `${orderId}/${docType}-${crypto.randomUUID()}.${ext}`
  // Read it first: browsers report an unreadable file (moved, renamed, still in iCloud) and a dropped
  // connection with the same vague message ("Load failed" in Safari).
  let contents
  try {
    contents = await file.arrayBuffer()
  } catch {
    throw new Error('the browser could not read this file. It may have been moved, renamed or changed. Choose it again.')
  }
  await uploadWithRetry(path, new Blob([contents], { type: file.type || 'application/octet-stream' }))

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

// { storage_path: signed URL } for showing label images on the factory cards.
export async function getFactoryPreviewUrls(paths) {
  const { data, error } = await factorySupabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error) throw error
  return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]))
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
  // Parts of a split order share their label files, so keep the file while another order uses it.
  const { data: others, error: othersError } = await supabase
    .from('order_documents')
    .select('id')
    .eq('storage_path', doc.storage_path)
    .limit(1)
  if (othersError) {
    console.error('Attachment row deleted but file left in place:', othersError)
    return
  }
  if (others.length > 0) return
  const { error } = await supabase.storage.from(BUCKET).remove([doc.storage_path])
  if (error) console.error('Attachment row deleted but file removal failed:', error)
}

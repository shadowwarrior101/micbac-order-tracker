import { supabase } from './supabase'

export async function getBrandingOptions() {
  const { data, error } = await supabase.from('branding_options').select('*').order('sort_order')
  if (error) throw error
  return data
}

// 'bags/...' photos ship with the site (public/bags); all others are in the packaging-images bucket.
export function brandingImageUrl(imagePath) {
  if (imagePath.startsWith('bags/')) return `${import.meta.env.BASE_URL}${imagePath}`
  return supabase.storage.from('packaging-images').getPublicUrl(imagePath).data.publicUrl
}

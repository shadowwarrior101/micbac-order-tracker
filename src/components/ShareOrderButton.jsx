import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { useBrandingOptions } from '../hooks/useBrandingOptions'
import { shareOrderCard } from '../lib/shareCard'

export default function ShareOrderButton({ order }) {
  const { byLabel, imageUrl } = useBrandingOptions()
  const [busy, setBusy] = useState(false)

  const handleShare = async () => {
    setBusy(true)
    try {
      const option = byLabel[order.branding]
      await shareOrderCard(order, option ? imageUrl(option.image_path) : null)
    } catch (err) {
      window.alert(`Couldn't share this order: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className="factory-share" onClick={handleShare} disabled={busy} title="Share as image">
      <Share2 size={16} /> {busy ? 'Preparing…' : 'Share'}
    </button>
  )
}

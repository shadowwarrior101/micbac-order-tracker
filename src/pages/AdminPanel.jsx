import { useState, useEffect, useCallback } from 'react'
import { RefreshCw, Download, BarChart2 } from 'lucide-react'
import TopNav from '../components/TopNav'
import OrderTable from '../components/OrderTable'
import { getOrders, getOrderStats, exportOrdersToCSV } from '../lib/supabase'
import '../styles/AdminPanel.css'

const STAT_ITEMS = [
  { key: 'total', label: 'Total Orders', cls: 'stat-total' },
  { key: 'pending', label: 'Pending', cls: 'stat-pending' },
  { key: 'production', label: 'In Production', cls: 'stat-production' },
  { key: 'labelled', label: 'Labels Applied', cls: 'stat-labelled' },
  { key: 'ready', label: 'Ready to Ship', cls: 'stat-ready' },
  { key: 'dispatched', label: 'Dispatched', cls: 'stat-dispatched' },
]

const BAR_ITEMS = [
  { key: 'pending', label: 'Pending', cls: 'bar-pending' },
  { key: 'production', label: 'Production', cls: 'bar-production' },
  { key: 'labelled', label: 'Labels Applied', cls: 'bar-labelled' },
  { key: 'ready', label: 'Ready', cls: 'bar-ready' },
  { key: 'dispatched', label: 'Dispatched', cls: 'bar-dispatched' },
]

export default function AdminPanel({ user, onLogout }) {
  const [orders, setOrders] = useState([])
  const [stats, setStats] = useState({ total: 0, pending: 0, production: 0, labelled: 0, ready: 0, dispatched: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = statusFilter !== 'all' ? { status: statusFilter } : {}
      const [ordersData, statsData] = await Promise.all([getOrders(params), getOrderStats()])
      setOrders(ordersData)
      setStats(statsData)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const maxCount = Math.max(
    ...BAR_ITEMS.map(({ key }) => stats[key] || 0),
    1,
  )

  return (
    <div className="admin-panel">
      <TopNav user={user} activePath="/admin" onLogout={onLogout}>
        <button className="btn-icon" onClick={fetchData} title="Refresh">
          <RefreshCw size={18} />
        </button>
        <button className="btn-secondary" onClick={() => exportOrdersToCSV(orders)}>
          <Download size={16} /> Export
        </button>
      </TopNav>

      <div className="admin-analytics">
        <div className="stat-grid">
          {STAT_ITEMS.map(({ key, label, cls }) => (
            <div key={key} className={`stat-box ${cls}`}>
              <span className="stat-number">{stats[key] || 0}</span>
              <span className="stat-name">{label}</span>
            </div>
          ))}
        </div>

        <div className="chart-card">
          <h3>
            <BarChart2 size={16} /> Status Distribution
          </h3>
          <div className="bar-chart">
            {BAR_ITEMS.map(({ key, label, cls }) => (
              <div key={key} className="bar-row">
                <span className="bar-label">{label}</span>
                <div className="bar-track">
                  <div
                    className={`bar-fill ${cls}`}
                    style={{ width: `${((stats[key] || 0) / maxCount) * 100}%` }}
                  />
                </div>
                <span className="bar-count">{stats[key] || 0}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="admin-content">
        <div className="admin-table-header">
          <h2>All Orders</h2>
          <div className="status-tabs">
            {[{ key: 'all', label: 'All' }, ...BAR_ITEMS].map(({ key, label }) => (
              <button
                key={key}
                className={`tab-btn ${statusFilter === key ? 'tab-active' : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="error-banner">
            {error}
            <button onClick={() => setError(null)}>✕</button>
          </div>
        )}

        {loading ? (
          <div className="loading-state">Loading data…</div>
        ) : orders.length === 0 ? (
          <div className="empty-state">No orders found.</div>
        ) : (
          <OrderTable orders={orders} role="admin" />
        )}
      </div>
    </div>
  )
}

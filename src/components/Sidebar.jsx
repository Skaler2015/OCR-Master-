import React from 'react'
import { useStore } from '../store'
import { LayoutDashboard, ScanText, Clock, Settings, KeyRound, Sun, Moon, Sparkles } from 'lucide-react'

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'studio', label: 'OCR Studio', icon: ScanText },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'license', label: 'License', icon: KeyRound }
]

export default function Sidebar() {
  const route = useStore((s) => s.route)
  const setRoute = useStore((s) => s.setRoute)
  const theme = useStore((s) => s.settings.theme)
  const updateSettings = useStore((s) => s.updateSettings)
  const license = useStore((s) => s.license)
  const pages = useStore((s) => s.pages)

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brandMark"><Sparkles size={20} /></div>
        <div>
          <div className="brandName">OCR Master <span>Pro</span></div>
          <div className="brandSub">Hindi + English · Offline</div>
        </div>
      </div>

      <nav className="nav">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`navItem ${route === id ? 'active' : ''}`}
            onClick={() => setRoute(id)}
          >
            <Icon size={18} />
            <span>{label}</span>
            {id === 'studio' && pages.length > 0 && <em className="navBadge">{pages.length}</em>}
          </button>
        ))}
      </nav>

      <div className="sidebarFoot">
        <div className={`licPill lic-${license.mode}`}>
          {license.mode === 'licensed' ? 'Licensed' :
            license.mode === 'trial' ? `Trial · ${license.daysLeft}d left` : 'Trial expired'}
        </div>
        <button
          className="themeToggle"
          title="Toggle theme"
          onClick={() => updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
      </div>
    </aside>
  )
}

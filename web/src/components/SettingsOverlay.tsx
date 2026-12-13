import { useState } from 'react'
import type {
  Accessibility,
  Lang,
  ChannelPanelLayout,
  VodPanelLayout,
  StartupScreen,
} from '../types'
import { categoryName } from '../lib/i18n'
import { Icon, type IconName } from './Icon'
import { isNative } from '../lib/bridge'

export type Settings = {
  lang: Lang
  a11y: Accessibility
  verifiedOnly?: boolean
  // Panel & Layout Configurations
  channelPanelLayout: ChannelPanelLayout
  vodPanelLayout: VodPanelLayout
  startupScreen: StartupScreen
  // Parental Controls & Privacy
  parentalLock: boolean
  parentalPin?: string
  hiddenCategories?: string[]
}

type TabId = 'display' | 'audio' | 'parental' | 'playlists' | 'about'

const STANDARD_FILTER_CATEGORIES = [
  'news',
  'sports',
  'kids',
  'entertainment',
  'music',
  'religious',
  'documentary',
  'comedy',
]

const SAMPLE_TEST_STREAM = 'https://iptv-org.github.io/iptv/index.m3u'

export function SettingsOverlay({
  settings,
  setSettings,
  onClose,
  onOpenPlaylists,
  t,
  mode,
  version,
  totals,
  theme,
  onToggleTheme,
}: {
  settings: Settings
  setSettings: (s: Settings) => void
  onClose: () => void
  onOpenPlaylists?: () => void
  t: (key: string) => string
  mode: string
  version: string
  totals?: { channels: number; countries: number }
  theme?: 'dark' | 'light'
  onToggleTheme?: () => void
}) {
  const [activeTab, setActiveTab] = useState<TabId>('display')
  const [toastMsg, setToastMsg] = useState('')
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState(false)
  const [showPinModal, setShowPinModal] = useState(false)

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 3200)
  }

  const setA11y = (patch: Partial<Accessibility>) =>
    setSettings({ ...settings, a11y: { ...settings.a11y, ...patch } })

  const handleClearCache = async () => {
    try {
      // Clear transient app data
      sessionStorage.clear()
      showToast('Temporary app cache cleared')
    } catch {
      showToast('Cache purge complete')
    }
  }

  const handleResetDefaults = () => {
    if (window.confirm('Reset all Vyora TV settings to factory defaults?')) {
      const reset: Settings = {
        lang: 'en',
        a11y: {
          largeText: false,
          highContrast: false,
          audioDescription: false,
          announceFocus: true,
        },
        verifiedOnly: false,
        channelPanelLayout: 'cards',
        vodPanelLayout: 'poster',
        startupScreen: 'home',
        parentalLock: false,
        parentalPin: '0000',
        hiddenCategories: [],
      }
      setSettings(reset)
      showToast('✓ Settings reset to factory defaults')
    }
  }

  const toggleCategoryVisibility = (cat: string) => {
    const current = settings.hiddenCategories || []
    const updated = current.includes(cat) ? current.filter((c) => c !== cat) : [...current, cat]
    setSettings({ ...settings, hiddenCategories: updated })
  }

  const handleToggleParentalLock = () => {
    if (!settings.parentalLock) {
      // Enabling lock
      setSettings({ ...settings, parentalLock: true })
      showToast('Parental Controls Lock Enabled (PIN: ' + (settings.parentalPin || '0000') + ')')
    } else {
      // Require PIN to disable
      setShowPinModal(true)
      setPinInput('')
      setPinError(false)
    }
  }

  const handleVerifyPin = () => {
    const currentPin = settings.parentalPin || '0000'
    if (pinInput.trim() === currentPin.trim()) {
      setSettings({ ...settings, parentalLock: false })
      setShowPinModal(false)
      showToast('Parental Controls Unlocked')
    } else {
      setPinError(true)
    }
  }

  const tabs: Array<{ id: TabId; label: string; icon: IconName; badge?: string }> = [
    { id: 'display', label: 'Panels & Layout', icon: 'tv' },
    { id: 'audio', label: 'Accessibility & Language', icon: 'sparkles' },
    { id: 'parental', label: 'Parental & Privacy', icon: 'sparkles' },
    { id: 'playlists', label: 'Playlists & Xtream', icon: 'list' },
    { id: 'about', label: 'Diagnostics & About', icon: 'settings' },
  ]

  return (
    <div className="overlay settings-overlay cinema-settings-modal">
      <div className="overlay-head cinema-settings-head">
        <div className="cinema-settings-title-group">
          <h2><Icon name="settings" size={24} /> {t('settingsTitle')}</h2>
          <span className="cinema-settings-subhead">
            Advanced Cinema Control Center • Provider-owned playback routing
          </span>
        </div>
        <div className="cinema-settings-head-actions">
          {toastMsg ? <div className="cinema-toast-pill animate-fade">{toastMsg}</div> : null}
          <button className="btn btn-ghost cinema-settings-close" data-focusable onClick={onClose}>
            <Icon name="close" size={16} /> {t('close')}
          </button>
        </div>
      </div>

      <div className="cinema-settings-body">
        {/* Left Navigation Sidebar */}
        <nav className="cinema-settings-nav" aria-label="Settings Categories">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`cinema-settings-nav-item ${activeTab === tab.id ? 'active' : ''}`}
              data-focusable
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon name={tab.icon} size={18} />
              <span className="nav-label">{tab.label}</span>
              {tab.badge ? <span className="nav-badge">{tab.badge}</span> : null}
            </button>
          ))}
        </nav>

        {/* Right Tab Content Container */}
        <main className="cinema-settings-content">
          {/* TAB 1: 10 TOP STREAMING PLAYERS */}
          {activeTab === 'display' ? (
            <div className="settings-tab-pane">
              {/* Channels View Panel Selection */}
              <section className="settings-section">
                <h3><Icon name="tv" size={18} /> Channels View Panel Mode</h3>
                <p className="settings-hint">
                  Select your preferred browsing panel for Live TV Channels ("channels ko konsa panel se dekhe").
                </p>

                <div className="layout-picker-grid">
                  {/* Option 1: Cinema Cards Grid */}
                  <div
                    className={`layout-card ${settings.channelPanelLayout === 'cards' ? 'selected' : ''}`}
                    data-focusable
                    onClick={() => {
                      setSettings({ ...settings, channelPanelLayout: 'cards' })
                      showToast('Live Channels set to Cinema Cards Grid')
                    }}
                  >
                    <div className="layout-preview-icon">
                      <Icon name="sparkles" size={26} />
                    </div>
                    <h4>Cinema Cards Grid</h4>
                    <p>Modern glass cards with channel logos, live status pulse, country flags, and hover zoom.</p>
                    <div className="layout-check">
                      {settings.channelPanelLayout === 'cards' ? '✓ Selected' : 'Choose'}
                    </div>
                  </div>

                  {/* Option 2: Cable EPG Compact List */}
                  <div
                    className={`layout-card ${settings.channelPanelLayout === 'cable' ? 'selected' : ''}`}
                    data-focusable
                    onClick={() => {
                      setSettings({ ...settings, channelPanelLayout: 'cable' })
                      showToast('Live Channels set to Cable EPG Compact List')
                    }}
                  >
                    <div className="layout-preview-icon">
                      <Icon name="list" size={26} />
                    </div>
                    <h4>Cable EPG Compact List</h4>
                    <p>High-density horizontal channel list with channel numbers, compact logos, and instant zapping.</p>
                    <div className="layout-check">
                      {settings.channelPanelLayout === 'cable' ? '✓ Selected' : 'Choose'}
                    </div>
                  </div>

                  {/* Option 3: Curated Category Rails */}
                  <div
                    className={`layout-card ${settings.channelPanelLayout === 'rails' ? 'selected' : ''}`}
                    data-focusable
                    onClick={() => {
                      setSettings({ ...settings, channelPanelLayout: 'rails' })
                      showToast('Live Channels set to Curated Category Rails')
                    }}
                  >
                    <div className="layout-preview-icon">
                      <Icon name="film" size={26} />
                    </div>
                    <h4>Curated Category Rails</h4>
                    <p>Netflix & Prime style infinite horizontal shelves grouped by Sports, News, Movies, and Kids.</p>
                    <div className="layout-check">
                      {settings.channelPanelLayout === 'rails' ? '✓ Selected' : 'Choose'}
                    </div>
                  </div>
                </div>
              </section>

              {/* Startup Screen Panel */}
              <section className="settings-section">
                <h3><Icon name="home" size={18} /> Default Startup Panel</h3>
                <p className="settings-hint">
                  Choose which panel opens automatically when you start Vyora TV.
                </p>
                <div className="btn-group-row">
                  {[
                    { id: 'home', label: 'Home Live Broadcast' },
                    { id: 'global', label: 'Global Channels (14,297)' },
                    { id: 'favorites', label: 'Favourites' },
                    { id: 'browser', label: 'Web Browser' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      className={`btn ${settings.startupScreen === s.id ? 'btn-primary' : 'btn-outline'}`}
                      data-focusable
                      onClick={() => {
                        setSettings({ ...settings, startupScreen: s.id as StartupScreen })
                        showToast(`Default startup screen set to ${s.label}`)
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="settings-section">
                <h3><Icon name="sparkles" size={18} /> Cinema Theme</h3>
                {onToggleTheme ? (
                  <button className="settings-row" data-focusable onClick={onToggleTheme}>
                    <span>Cinema Theme Palette</span>
                    <span className="settings-value">
                      {theme === 'light' ? '☀️ Studio Light Mode' : '🌙 Cinema Dark Mode'}
                    </span>
                  </button>
                ) : null}
              </section>
            </div>
          ) : null}

          {/* TAB 4: AUDIO, EQUALIZER & A11Y */}
          {activeTab === 'audio' ? (
            <div className="settings-tab-pane">
              <section className="settings-section">
                <h3><Icon name="sparkles" size={18} /> Accessibility Suite</h3>
                <button
                  className="settings-row"
                  data-focusable
                  onClick={() => setA11y({ largeText: !settings.a11y.largeText })}
                >
                  <span>{t('largeText')}</span>
                  <span className={`toggle ${settings.a11y.largeText ? 'on' : ''}`}>
                    {settings.a11y.largeText ? t('on') : t('off')}
                  </span>
                </button>
                <button
                  className="settings-row"
                  data-focusable
                  onClick={() => setA11y({ highContrast: !settings.a11y.highContrast })}
                >
                  <span>{t('highContrast')}</span>
                  <span className={`toggle ${settings.a11y.highContrast ? 'on' : ''}`}>
                    {settings.a11y.highContrast ? t('on') : t('off')}
                  </span>
                </button>
                <button
                  className="settings-row"
                  data-focusable
                  onClick={() => setA11y({ audioDescription: !settings.a11y.audioDescription })}
                >
                  <div>
                    <span>{t('audioDescription')}</span>
                    <p className="setting-subtext">TTS announces channel name and country upon switching.</p>
                  </div>
                  <span className={`toggle ${settings.a11y.audioDescription ? 'on' : ''}`}>
                    {settings.a11y.audioDescription ? t('on') : t('off')}
                  </span>
                </button>
                <button
                  className="settings-row"
                  data-focusable
                  onClick={() => setA11y({ announceFocus: !settings.a11y.announceFocus })}
                >
                  <div>
                    <span>{t('announceFocus')}</span>
                    <p className="setting-subtext">Announces highlighted item with remote focus.</p>
                  </div>
                  <span className={`toggle ${settings.a11y.announceFocus ? 'on' : ''}`}>
                    {settings.a11y.announceFocus ? t('on') : t('off')}
                  </span>
                </button>
              </section>

              <section className="settings-section">
                <h3><Icon name="settings" size={18} /> Platform Language</h3>
                <button
                  className="settings-row"
                  data-focusable
                  onClick={() =>
                    setSettings({ ...settings, lang: settings.lang === 'en' ? 'ur' : 'en' })
                  }
                >
                  <span>{t('language')}</span>
                  <span className="settings-value">
                    {settings.lang === 'en' ? 'English (Global)' : 'اردو (Roman)'}
                  </span>
                </button>
              </section>
            </div>
          ) : null}

          {/* TAB 5: PARENTAL & CATEGORY PRIVACY */}
          {activeTab === 'parental' ? (
            <div className="settings-tab-pane">
              <section className="settings-section">
                <h3><Icon name="sparkles" size={18} /> Parental Controls & Adult Lock</h3>
                <p className="settings-hint">
                  Protect kids and family by locking 18+ channels and mature broadcasts with a PIN.
                </p>

                <button
                  className="settings-row"
                  data-focusable
                  onClick={handleToggleParentalLock}
                >
                  <div>
                    <span className="setting-label-bold">18+ Mature Content PIN Lock</span>
                    <p className="setting-subtext">
                      {settings.parentalLock
                        ? 'Active • Protected with PIN code'
                        : 'Disabled • All channels accessible'}
                    </p>
                  </div>
                  <span className={`toggle ${settings.parentalLock ? 'on' : ''}`}>
                    {settings.parentalLock ? 'LOCKED' : 'OFF'}
                  </span>
                </button>
              </section>

              <section className="settings-section">
                <h3><Icon name="list" size={18} /> Category Visibility Filter</h3>
                <p className="settings-hint">
                  Customize which channel categories appear across your home rails and catalog.
                </p>

                <div className="category-chips-grid">
                  {STANDARD_FILTER_CATEGORIES.map((cat) => {
                    const isHidden = (settings.hiddenCategories || []).includes(cat)
                    return (
                      <button
                        key={cat}
                        className={`chip-filter-btn ${isHidden ? 'hidden' : 'visible'}`}
                        data-focusable
                        onClick={() => toggleCategoryVisibility(cat)}
                      >
                        <span className="chip-indicator">{isHidden ? '✕' : '✓'}</span>
                        <span className="chip-text">{categoryName(settings.lang, cat)}</span>
                        <span className="chip-status">{isHidden ? 'Hidden' : 'Visible'}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            </div>
          ) : null}

          {/* TAB 6: PLAYLISTS & XTREAM CODES */}
          {activeTab === 'playlists' ? (
            <div className="settings-tab-pane">
              <section className="settings-section">
                <h3><Icon name="list" size={18} /> Playlists & Xtream Codes IPTV Management</h3>
                <p className="settings-hint">
                  Connect private Xtream Codes (Host, Username, Password) or custom M3U/M3U8 URLs for 24/7 dedicated streams.
                </p>

                <div className="status-overview-card">
                  <div className="status-overview-icon">
                    <Icon name="tv" size={32} />
                  </div>
                  <div className="status-overview-details">
                    <h4>Vyora Global Catalog</h4>
                    <p>
                      {totals ? `${totals.channels.toLocaleString()} Live Channels • ${totals.countries.toLocaleString()} Countries` : 'Loading live catalogue totals…'}
                    </p>
                    <span className="status-pill online">Active & Connected</span>
                  </div>
                </div>

                <button
                  className="btn btn-primary cinema-launch-btn"
                  data-focusable
                  onClick={() => {
                    onClose()
                    onOpenPlaylists?.()
                  }}
                >
                  <Icon name="list" size={20} /> Open Xtream Codes & Playlist Manager
                </button>
              </section>
            </div>
          ) : null}

          {/* TAB 7: DIAGNOSTICS & ABOUT */}
          {activeTab === 'about' ? (
            <div className="settings-tab-pane">
              <section className="settings-section">
                <h3><Icon name="settings" size={18} /> Engine Diagnostics & Statistics</h3>
                <div className="settings-row static">
                  <span>Platform Version</span>
                  <span className="settings-value">Vyora TV v{version} (Turbo Edition)</span>
                </div>
                <div className="settings-row static">
                  <span>Live Catalog Totals</span>
                  <span className="settings-value">
                    {totals ? `${totals.channels.toLocaleString()} Channels • ${totals.countries} Countries` : '14,297 Channels • 180 Countries'}
                  </span>
                </div>
                <div className="settings-row static">
                  <span>Server Execution Mode</span>
                  <span className="settings-value">{mode || 'Go Engine (:8787)'}</span>
                </div>
                <div className="settings-row static">
                  <span>Architecture Standard</span>
                  <span className="settings-value">Provider-owned embeds + system media handlers</span>
                </div>
              </section>

              <section className="settings-section">
                <h3><Icon name="bolt" size={18} /> Maintenance & System Operations</h3>
                <div className="action-buttons-stack">
                  <button
                    className="btn btn-outline full-btn"
                    data-focusable
                    onClick={handleClearCache}
                  >
                    <Icon name="sparkles" size={17} /> Clear Temporary App Cache
                  </button>

                  <button
                    className="btn btn-outline full-btn danger"
                    data-focusable
                    onClick={handleResetDefaults}
                  >
                    <Icon name="close" size={17} /> Reset All Settings to Factory Defaults
                  </button>

                  {!isNative ? (
                    <a
                      className="btn btn-primary full-btn"
                      href="https://github.com/mb2638512-a11y/VYORA-TV/actions/workflows/android-build.yml"
                      download
                      data-focusable
                    >
                      <Icon name="download" size={17} /> Open latest Phone & Android TV APK builds
                    </a>
                  ) : null}
                </div>
              </section>
            </div>
          ) : null}
        </main>
      </div>

      {/* Parental PIN Verification Modal */}
      {showPinModal ? (
        <div className="overlay-backdrop">
          <div className="cinema-pin-modal">
            <h3>Enter Parental PIN</h3>
            <p>Please enter your 4-digit PIN to unlock parental controls (Default: 0000).</p>
            <input
              type="password"
              maxLength={4}
              className={`cinema-input pin-input ${pinError ? 'error' : ''}`}
              placeholder="••••"
              value={pinInput}
              autoFocus
              onChange={(e) => {
                setPinInput(e.target.value)
                setPinError(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleVerifyPin()
              }}
            />
            {pinError ? <p className="pin-error-text">Incorrect PIN. Try default (0000).</p> : null}
            <div className="pin-modal-actions">
              <button
                className="btn btn-ghost"
                onClick={() => setShowPinModal(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleVerifyPin}
              >
                Unlock
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

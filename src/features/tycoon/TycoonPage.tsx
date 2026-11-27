import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { ART, PLACEHOLDER_TINT } from './game/assets'
import { PhaserGame } from './game/PhaserGame'
import { SHOP_BY_ID } from './economy/catalog'
import { actions, useTycoonStore } from './tycoon.store'
import { rupiah, timescaleLabel, slotLabel } from './tycoon.mapper'
import { ICONS } from './ui/icons'
import type { ArmId, Building, Level, ShopTypeId, Timescale } from './tycoon.types'
import '../../styles/tycoon.css'

const rp = rupiah
const THUMB = (type: ShopTypeId, level: Level = 1) => `/assets/shops/lv${level}/${ART[type]}_R.png`
/** Placeholder art (the electronic store reuses the arcade sprite) is tinted so it reads as new. */
const THUMB_TINT = (type: ShopTypeId) =>
  PLACEHOLDER_TINT[type] ? { filter: 'hue-rotate(200deg) saturate(1.5)' } : undefined
const SPEEDS: Timescale[] = [1, 2, 0.5]
type Panel = 'shop' | 'land' | null

export function TycoonPage() {
  const snapshot = useTycoonStore()
  const [buildType, setBuildType] = useState<ShopTypeId | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [speed, setSpeed] = useState<Timescale>(1)

  const paused = snapshot.timescale === 0
  const selected = snapshot.buildings.find((building) => building.id === snapshot.selectedId) ?? null
  const mergeMode = snapshot.mergeFrom !== null

  const pickShop = (id: ShopTypeId) => {
    setBuildType((current) => (current === id ? null : id))
    setPanel(null)
  }

  const handleCell = useCallback(
    (cell: { arm: ArmId; slot: number }) => {
      if (!buildType) return
      actions.build(buildType, cell.arm, cell.slot)
    },
    [buildType],
  )

  const handleBuilding = useCallback((id: string) => {
    const state = useTycoonStore.getState()
    if (state.mergeFrom && state.mergeFrom !== id) {
      actions.merge(id)
      return
    }
    // Opening the info sheet ends any pending placement, so the two hints never compete.
    setBuildType(null)
    actions.select(id)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // The building sheet stays until its own close button is pressed.
      setPanel(null)
      setBuildType(null)
      actions.cancelMerge()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const cycleSpeed = () => {
    const next = speed === 1 ? 2 : speed === 2 ? 0.5 : 1
    setSpeed(next)
    // Choosing a speed while paused only remembers it; play stays paused until resumed.
    actions.setTimescale(paused ? 0 : next)
  }

  return (
    <main className="ty" style={{ '--panel': `url(${ICONS.panel})` } as CSSProperties}>
      <div className="ty-stage">
        <PhaserGame buildType={buildType} onCell={handleCell} onBuilding={handleBuilding} />
      </div>

      <div className="ty-bars">
        <Bar icon="money" value={rp(snapshot.money)} label="Uang" />
        <Bar icon="served" value={String(snapshot.served)} label="Terlayani" />
        <Bar icon="parking" value={`${snapshot.parking}/${snapshot.capacity}`} label="Parkir" />
      </div>

      <div className="ty-clock">
        <button
          type="button"
          className="ty-icon-btn"
          onClick={() => actions.setTimescale(paused ? speed : 0)}
          aria-label={paused ? 'Lanjutkan waktu' : 'Jeda waktu'}
          title={paused ? 'Lanjutkan' : 'Jeda'}
        >
          <img src={paused ? ICONS.play : ICONS.pause} alt="" />
        </button>
        <button
          type="button"
          className={`ty-icon-btn ty-icon-btn--speed ${paused ? 'is-paused' : ''}`}
          onClick={cycleSpeed}
          aria-label={`Kecepatan ${timescaleLabel(paused ? speed : snapshot.timescale)}`}
          title="Kecepatan waktu"
        >
          <img src={ICONS.speed} alt="" />
          <b>{timescaleLabel(paused ? speed : snapshot.timescale)}</b>
        </button>
      </div>

      <div className="ty-toasts">
        {snapshot.toasts.map((toast) => (
          <p key={toast.id} className={`ty-toast ty-toast--${toast.kind}`}>{toast.text}</p>
        ))}
      </div>

      {buildType && (
        <div className="ty-hint">
          <img src={THUMB(buildType)} alt="" style={THUMB_TINT(buildType)} />
          <span><b>{SHOP_BY_ID[buildType].name}</b> — klik petak batu kosong</span>
          <button type="button" onClick={() => setBuildType(null)} aria-label="Batal">
            <img src={ICONS.close} alt="" />
          </button>
        </div>
      )}
      {mergeMode && (
        <div className="ty-hint ty-hint--merge">
          <span>
            <b>Merge</b> — klik Lv2{' '}
            {SHOP_BY_ID[snapshot.buildings.find((b) => b.id === snapshot.mergeFrom)?.type ?? 'minimarket'].name}{' '}
            lainnya
          </span>
          <button type="button" onClick={() => actions.cancelMerge()} aria-label="Batal">
            <img src={ICONS.close} alt="" />
          </button>
        </div>
      )}

      <div className="ty-dock">
        <button type="button" className="ty-act" onClick={() => setPanel('land')}>
          <img src={ICONS.land} alt="" />
          <span>Lahan</span>
        </button>
        <button type="button" className="ty-act ty-act--shop" onClick={() => setPanel('shop')}>
          <img src={ICONS.shop} alt="" />
          <span>Shop</span>
        </button>
      </div>

      <div className={`ty-veil ${panel ? 'is-on' : ''}`} onClick={() => setPanel(null)} />

      <aside className={`ty-drawer ${panel === 'shop' ? 'is-on' : ''}`} aria-hidden={panel !== 'shop'}>
        <header className="ty-drawer__head">
          <div>
            <h2>Toko</h2>
            <small>{snapshot.cellsUsed}/{snapshot.cellsTotal} petak terpakai</small>
          </div>
          <button type="button" className="ty-close" onClick={() => setPanel(null)} aria-label="Tutup">
            <img src={ICONS.close} alt="" />
          </button>
        </header>
        <div className="ty-drawer__list">
          {snapshot.shops.map((shop) => (
            <button
              key={shop.id}
              type="button"
              onClick={() => pickShop(shop.id)}
              className={[
                'ty-shop',
                buildType === shop.id ? 'is-on' : '',
                shop.locked ? 'is-locked' : '',
                shop.cells >= shop.maxCells ? 'is-full' : '',
              ].join(' ')}
              title={shop.locked ? `Terbuka di ${shop.unlock} pelanggan` : shop.name}
            >
              <img src={THUMB(shop.id)} alt="" style={THUMB_TINT(shop.id)} />
              <span className="ty-shop__text">
                <strong>{shop.name}</strong>
                <small>{shop.locked ? `${shop.unlock} pelanggan` : rp(shop.buy)}</small>
                {shop.locked ? (
                  <span className="ty-shop__bar">
                    <i style={{ width: `${shop.unlockProgress * 100}%` }} />
                  </span>
                ) : (
                  <span className="ty-pips">
                    {[0, 1, 2, 3].map((index) => (
                      <i key={index} className={index < shop.cells ? 'is-on' : ''} />
                    ))}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <div className={`ty-modal ${panel === 'land' ? 'is-on' : ''}`} aria-hidden={panel !== 'land'}>
        <header className="ty-modal__head">
          <div className="ty-modal__title">
            <img src={ICONS.land} alt="" />
            <h2>Lahan</h2>
          </div>
          <button type="button" className="ty-close" onClick={() => setPanel(null)} aria-label="Tutup">
            <img src={ICONS.close} alt="" />
          </button>
        </header>
        <PlotCard />
      </div>

      <section className={`ty-sheet ${selected ? 'is-on' : ''}`} aria-hidden={!selected}>
        {selected && <Inspector building={selected} mergeMode={mergeMode} />}
      </section>
    </main>
  )
}

function Bar({ icon, value, label }: { icon: 'money' | 'served' | 'parking'; value: string; label: string }) {
  return (
    <div className={`ty-bar ty-bar--${icon}`} aria-label={`${label}: ${value}`}>
      <img src={ICONS[icon]} alt="" />
      <strong>{value}</strong>
    </div>
  )
}

function Inspector({ building, mergeMode }: { building: Building; mergeMode: boolean }) {
  const snapshot = useTycoonStore()
  const shop = SHOP_BY_ID[building.type]
  const view = snapshot.shops.find((entry) => entry.id === building.type)
  const served = view?.served ?? 0
  const isMerging = snapshot.mergeFrom === building.id
  const upGate = served >= 50

  return (
    <div className="ty-card">
      <header className="ty-card__head">
        <img className="ty-card__art" src={THUMB(building.type, building.level)} alt="" style={THUMB_TINT(building.type)} />
        <div className="ty-card__title">
          <h2>{shop.name}</h2>
          <p>Lv{building.level} · {slotLabel(building.arm, building.slot)}</p>
        </div>
        <button type="button" className="ty-close" onClick={() => actions.select(null)} aria-label="Tutup">
          <img src={ICONS.close} alt="" />
        </button>
      </header>

      <dl className="ty-facts">
        <div><dt>Bayar / pelanggan</dt><dd>{rp(shop.income[building.level - 1])}</dd></div>
        <div><dt>Tangkapan</dt><dd>{Math.round((view?.capture[building.level - 1] ?? 0) * 100)}%</dd></div>
        <div><dt>Efektif</dt><dd>{rp(view?.effective[building.level - 1] ?? 0)}</dd></div>
        <div><dt>Terlayani</dt><dd>{served}{building.level === 1 ? ' / 50' : ''}</dd></div>
      </dl>

      <div className="ty-card__actions">
        {building.level === 1 && (
          <button
            type="button"
            className="ty-cta"
            disabled={!upGate || snapshot.money < shop.upgrade}
            onClick={() => actions.upgrade(building.id)}
          >
            {upGate ? `Naik ke Lv2 · ${rp(shop.upgrade)}` : `Butuh ${50 - served} pelanggan lagi`}
          </button>
        )}
        {building.level === 2 && (
          <button
            type="button"
            className={`ty-cta ${isMerging ? 'is-on' : ''}`}
            onClick={() => (isMerging ? actions.cancelMerge() : actions.startMerge(building.id))}
          >
            {isMerging ? 'Pilih Lv2 lainnya…' : mergeMode ? 'Lanjutkan merge' : 'Merge jadi Lv3 · gratis'}
          </button>
        )}
        {building.level === 3 && <p className="ty-note">Level maksimum — 2 petak terpakai.</p>}
        <button type="button" className="ty-cta ty-cta--ghost" onClick={() => actions.sell(building.id)}>
          Jual · +{rp((shop.buy + (building.level >= 2 ? shop.upgrade : 0)) * 0.75)}
        </button>
      </div>
    </div>
  )
}

function PlotCard() {
  const snapshot = useTycoonStore()
  const next = snapshot.plotTier < 3 ? snapshot.plotTier + 1 : null
  return (
    <div className="ty-plot">
      <p>
        Tier {snapshot.plotTier} · {snapshot.armCells * 2} petak · parkir {snapshot.capacity}
      </p>
      {next ? (
        <>
          <p className="ty-note">
            Tier {next}: {snapshot.armCells * 2 + 2} petak, parkir {snapshot.capacity + 60}.
            {' '}Butuh {snapshot.plotGate} pelanggan terlayani.
          </p>
          <button
            type="button"
            className="ty-cta"
            disabled={!snapshot.canUpgradePlot}
            onClick={() => actions.upgradePlot()}
          >
            {snapshot.served < snapshot.plotGate
              ? `Butuh ${snapshot.plotGate - snapshot.served} terlayani lagi`
              : `Buka tier ${next} · ${rp(snapshot.plotCost)}`}
          </button>
        </>
      ) : (
        <p className="ty-note">Lahan sudah maksimum.</p>
      )}
    </div>
  )
}

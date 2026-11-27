import { useCallback, useEffect, useState } from 'react'
import { ART, PLACEHOLDER_TINT } from './game/assets'
import { PhaserGame } from './game/PhaserGame'
import { SHOP_BY_ID } from './economy/catalog'
import { actions, useTycoonStore } from './tycoon.store'
import { percent, rupiah, timescaleLabel, slotLabel } from './tycoon.mapper'
import type { ArmId, Building, ShopTypeId, Timescale } from './tycoon.types'
import '../../styles/tycoon.css'

const rp = rupiah
const THUMB = (type: ShopTypeId, level = 1) => (`/assets/shops/lv${level}/${ART[type]}_R.png`)
const SCALES: Timescale[] = [0, 0.5, 1, 2]

export function TycoonPage() {
  const snapshot = useTycoonStore()
  const [buildType, setBuildType] = useState<ShopTypeId | null>(null)
  const [tab, setTab] = useState<'shops' | 'detail'>('shops')

  const pickShop = (id: ShopTypeId) => setBuildType((current) => (current === id ? null : id))

  const handleCell = useCallback(
    (cell: { arm: ArmId; slot: number }) => {
      if (!buildType) {
        actions.select(null)
        return
      }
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
    actions.select(state.selectedId === id ? null : id)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBuildType(null)
        actions.cancelMerge()
        actions.select(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const selected = snapshot.buildings.find((building) => building.id === snapshot.selectedId) ?? null
  const mergeMode = snapshot.mergeFrom !== null
  const progress = Math.min(1, snapshot.progress)

  return (
    <main className="tg">
      <header className="tg-top">
        <div className="tg-brand">
          <span className="tg-brand__mark">RT</span>
          <div>
            <strong>Rally Tycoon</strong>
            <small>Pulau {snapshot.plotTier} · {snapshot.armCells} petak/sayap</small>
          </div>
        </div>

        <div className="tg-stats">
          <Stat label="Uang" value={rp(snapshot.money)} tone="gold" />
          <Stat label="Pelanggan" value={String(snapshot.arrived)} tone="cream" />
          <Stat label="Terlayani" value={String(snapshot.served)} tone="green" />
          <Stat label="Parkir" value={`${snapshot.parking}/${snapshot.capacity}`} tone="sky" />
          <Stat label="Jenis" value={`${snapshot.types}/14`} tone="rust" />
        </div>

        <div className="tg-meter">
          <div className="tg-meter__head">
            <span>Potensi pulau</span>
            <b>{percent(progress)}</b>
          </div>
          <div className="tg-meter__bar">
            <i style={{ width: `${Math.max(1.5, progress * 100)}%` }} />
          </div>
          <small>{rp(snapshot.total)} / {rp(370_000)} per pelanggan</small>
        </div>
      </header>

      <div className="tg-body">
        <aside className="tg-rail tg-rail--shops">
          <div className="tg-rail__head">
            <h2>Toko</h2>
            <span>{snapshot.cellsUsed}/{snapshot.cellsTotal} petak</span>
          </div>
          <div className="tg-shops">
            {snapshot.shops.map((shop) => (
              <button
                key={shop.id}
                type="button"
                onClick={() => pickShop(shop.id)}
                className={[
                  'tg-shop',
                  buildType === shop.id ? 'is-on' : '',
                  shop.locked ? 'is-locked' : '',
                  shop.cells >= shop.maxCells ? 'is-full' : '',
                ].join(' ')}
                title={shop.locked ? `Terbuka di ${shop.unlock} pelanggan` : shop.name}
              >
                <img
                  src={THUMB(shop.id)}
                  alt=""
                  style={PLACEHOLDER_TINT[shop.id] ? { filter: 'hue-rotate(200deg) saturate(1.5)' } : undefined}
                />
                <span className="tg-shop__text">
                  <strong>{shop.name}</strong>
                  <small>{rp(shop.buy)}</small>
                  {shop.locked ? (
                    <span className="tg-shop__bar">
                      <i style={{ width: `${shop.unlockProgress * 100}%` }} />
                    </span>
                  ) : (
                    <span className="tg-pips">
                      {[0, 1, 2, 3].map((index) => (
                        <i key={index} className={index < shop.cells ? 'is-on' : ''} />
                      ))}
                    </span>
                  )}
                </span>
                {shop.locked && <em>{shop.unlock}</em>}
              </button>
            ))}
          </div>
        </aside>

        <section className="tg-board">
          <PhaserGame buildType={buildType} onCell={handleCell} onBuilding={handleBuilding} />

          <div className="tg-toasts">
            {snapshot.toasts.map((toast) => (
              <p key={toast.id} className={`tg-toast tg-toast--${toast.kind}`}>{toast.text}</p>
            ))}
          </div>

          {buildType && (
            <div className="tg-hint">
              <b>{SHOP_BY_ID[buildType].name}</b> — klik petak kosong untuk membangun
              <button type="button" onClick={() => setBuildType(null)}>Batal</button>
            </div>
          )}
          {mergeMode && (
            <div className="tg-hint tg-hint--merge">
              <b>Merge</b> — klik Lv2 {SHOP_BY_ID[snapshot.buildings.find((b) => b.id === snapshot.mergeFrom)?.type ?? 'minimarket'].name} lainnya
              <button type="button" onClick={() => actions.cancelMerge()}>Batal</button>
            </div>
          )}
        </section>

        <aside className="tg-rail tg-rail--side">
          <div className="tg-tabs">
            <button type="button" className={tab === 'shops' ? 'is-on' : ''} onClick={() => setTab('shops')}>
              Detail
            </button>
            <button type="button" className={tab === 'detail' ? 'is-on' : ''} onClick={() => setTab('detail')}>
              Antrean
            </button>
          </div>

          {tab === 'shops' ? (
            selected ? (
              <Inspector building={selected} mergeMode={mergeMode} />
            ) : (
              <p className="tg-empty">Klik bangunan di peta untuk melihat detail, atau pilih toko di kiri lalu klik petak kosong.</p>
            )
          ) : (
            <div className="tg-queue">
              <h3>Pelanggan berikutnya</h3>
              <div className="tg-chips">
                {snapshot.nextCards.map((card, index) => (
                  <span key={`${card.id}-${index}`} className="tg-chip">
                    <i style={{ background: `#${card.tint.toString(16).padStart(6, '0')}` }} />
                    {card.name}
                  </span>
                ))}
              </div>
              <p className="tg-note">
                Deck 900 kartu dibagi rata; kartu langka tidak pernah menumpuk. Kartu menentukan
                pengali bayaran di kasir.
              </p>
            </div>
          )}

          <div className="tg-scale">
            <h3>Waktu</h3>
            <div className="tg-scale__row">
              {SCALES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={snapshot.timescale === value ? 'is-on' : ''}
                  onClick={() => actions.setTimescale(value)}
                >
                  {value === 0 ? 'II' : timescaleLabel(value)}
                </button>
              ))}
            </div>
          </div>

          <PlotCard />

          <p className="tg-rules">
            4 petak per jenis · Lv2 di 50 pelanggan · Lv3 = merge 2 Lv2 gratis · jual kembali 75%
          </p>
        </aside>
      </div>
    </main>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`tg-stat tg-stat--${tone}`}>
      <span>{label}</span>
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
    <div className="tg-inspector">
      <div className="tg-inspector__head">
        <img
          src={THUMB(building.type, building.level)}
          alt=""
          style={PLACEHOLDER_TINT[building.type] ? { filter: 'hue-rotate(200deg) saturate(1.5)' } : undefined}
        />
        <div>
          <h3>{shop.name}</h3>
          <p>Lv{building.level} · {slotLabel(building.arm, building.slot)}</p>
        </div>
      </div>

      <dl className="tg-facts">
        <div><dt>Bayar / pelanggan</dt><dd>{rp(shop.income[building.level - 1])}</dd></div>
        <div><dt>Tangkapan</dt><dd>{Math.round((view?.capture[building.level - 1] ?? 0) * 100)}%</dd></div>
        <div><dt>Efektif</dt><dd>{rp(view?.effective[building.level - 1] ?? 0)}</dd></div>
        <div><dt>Terlayani</dt><dd>{served}{building.level === 1 ? ' / 50' : ''}</dd></div>
      </dl>

      {building.level === 1 && (
        <button
          type="button"
          className="tg-btn"
          disabled={!upGate || snapshot.money < shop.upgrade}
          onClick={() => actions.upgrade(building.id)}
        >
          {upGate ? `Naik ke Lv2 · ${rp(shop.upgrade)}` : `Butuh ${50 - served} pelanggan lagi`}
        </button>
      )}

      {building.level === 2 && (
        <button
          type="button"
          className={`tg-btn ${isMerging ? 'is-on' : ''}`}
          onClick={() => (isMerging ? actions.cancelMerge() : actions.startMerge(building.id))}
        >
          {isMerging ? 'Pilih Lv2 lainnya…' : mergeMode ? 'Lanjutkan merge' : 'Merge jadi Lv3 · gratis'}
        </button>
      )}

      {building.level === 3 && <p className="tg-note tg-note--good">Level maksimum — 2 petak terpakai.</p>}

      <button type="button" className="tg-btn tg-btn--ghost" onClick={() => actions.sell(building.id)}>
        Jual · +{rp((shop.buy + (building.level >= 2 ? shop.upgrade : 0)) * 0.75)}
      </button>
    </div>
  )
}

function PlotCard() {
  const snapshot = useTycoonStore()
  const next = snapshot.plotTier < 3 ? snapshot.plotTier + 1 : null
  return (
    <div className="tg-plot">
      <h3>Lahan</h3>
      <p>Tier {snapshot.plotTier} · {snapshot.armCells * 2} petak · parkir {snapshot.capacity}</p>
      {next && (
        <button
          type="button"
          className="tg-btn"
          disabled={!snapshot.canUpgradePlot}
          onClick={() => actions.upgradePlot()}
        >
          {snapshot.served < snapshot.plotGate
            ? `Butuh ${snapshot.plotGate - snapshot.served} terlayani lagi`
            : `Buka tier ${next} · ${rp(snapshot.plotCost)}`}
        </button>
      )}
    </div>
  )
}

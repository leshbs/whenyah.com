import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ART, PLACEHOLDER_TINT, spriteAnchor } from './game/assets'
import { PhaserGame } from './game/PhaserGame'
import { GATE_UP2, SELL_REFUND, SHOP_BY_ID } from './economy/catalog'
import { actions, useTycoonStore } from './tycoon.store'
import { rupiah, timescaleLabel } from './tycoon.mapper'
import { ICONS } from './ui/icons'
import { spriteFit } from './ui/spriteCrops'
import type { ArmId, Building, Level, ShopTypeId, Timescale } from './tycoon.types'
import '../../styles/tycoon.css'

const rp = rupiah
const THUMB = (type: ShopTypeId, level: Level = 1) => `/assets/shops/lv${level}/${ART[type]}_R.png`
/** Placeholder art (the electronic store reuses the arcade sprite) is tinted so it reads as new. */
const THUMB_TINT = (type: ShopTypeId) =>
  PLACEHOLDER_TINT[type] ? { filter: 'hue-rotate(200deg) saturate(1.5)' } : undefined
/**
 * Portrait art: the sprite PNG is mostly transparent padding, so the slot shows only the
 * measured alpha box and scales that into the 60x76 hole - the same crop-and-fit the
 * reference menu uses. Without it the building renders at roughly half the intended size.
 */
/**
 * The portrait is a miniature of the map: the shop stands on its own isometric plot. The
 * art is drawn 1:1 with the world (one cell = 64x32 art pixels), so scaling the art by `k`
 * also scales the plot to 64k x 32k - one grass tile for Lv1/Lv2, two for the merged Lv3.
 */
const PREVIEW = { inset: 4, width: 60, height: 76, baseY: 62, cellW: 64, cellH: 32 }

const previewStyle = (type: ShopTypeId, level: Level) => {
  const fit = spriteFit(level, ART[type])
  const { dx, dy } = spriteAnchor(type, level, 'R')
  const { k } = fit
  const canvasW = fit.sw * k
  const canvasH = fit.sh * k
  // Same anchoring the scene uses: the art's measured ground vertex lands on the base point,
  // so the plot diamond drawn under the shop sits exactly on top of a grass tile.
  // Centre the visible art (not the canvas - Lv3 art sits far off its canvas centre), then
  // hang it from the ground line and slide the grass to that very point.
  const baseX = PREVIEW.width / 2 + dx * k + canvasW / 2 - (fit.x + fit.w / 2) * k
  const canvasLeft = PREVIEW.inset + baseX - dx * k - canvasW / 2
  const canvasTop = PREVIEW.inset + PREVIEW.baseY + dy * k - canvasH
  const px = (value: number) => `calc(${value.toFixed(2)}px*var(--s))`
  const tileW = PREVIEW.cellW * k
  const tileH = PREVIEW.cellH * k
  return {
    sprite: {
      width: px(fit.w * k),
      height: px(fit.h * k),
      left: px(canvasLeft + fit.x * k),
      top: px(canvasTop + fit.y * k),
      backgroundSize: `${px(canvasW)} ${px(canvasH)}`,
      backgroundPosition: `${px(-fit.x * k)} ${px(-fit.y * k)}`,
    } as CSSProperties,
    // Tile size and the offset that puts a diamond vertex on the base point, in native px.
    grass: {
      '--gw': tileW.toFixed(2),
      '--gh': tileH.toFixed(2),
      '--gx': (baseX - tileW / 2).toFixed(2),
      '--gy': (PREVIEW.baseY - tileH / 2).toFixed(2),
    } as CSSProperties,
  }
}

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
  const lastShown = useRef<Building | null>(null)
  if (selected) lastShown.current = selected
  const shown = selected ?? lastShown.current

  const pickShop = (id: ShopTypeId) => {
    setBuildType((current) => (current === id ? null : id))
    setPanel(null)
  }

  const handleCell = useCallback(
    (cell: { arm: ArmId; slot: number }) => {
      // A tap on the map is a destination while a building is armed for moving.
      if (useTycoonStore.getState().moveFrom) {
        actions.moveTo(cell.arm, cell.slot)
        return
      }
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

  // The island owns every gesture on this route, so the page behind it must not scroll.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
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
    <main className="ty">
      <div className="ty-stage">
        <PhaserGame buildType={buildType} onCell={handleCell} onBuilding={handleBuilding} />
      </div>

      <div className="ty-stats">
        <Bar icon="money" value={rp(snapshot.money)} label="Uang" />
        <Bar icon="served" value={String(snapshot.served)} label="Terlayani" />
        <Bar icon="parking" value={`${snapshot.parking}/${snapshot.capacity}`} label="Parkir" />
      </div>

      <div className="ty-clock">
        <button
          type="button"
          className="ty-sq"
          onClick={() => actions.setTimescale(paused ? speed : 0)}
          aria-label={paused ? 'Lanjutkan waktu' : 'Jeda waktu'}
          title={paused ? 'Lanjutkan' : 'Jeda'}
        >
          <img src={paused ? ICONS.play : ICONS.pause} alt="" />
        </button>
        <button
          type="button"
          className={`ty-sq ty-sq--wide ${paused ? 'is-paused' : ''}`}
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
          <button type="button" className="ty-close ty-close--paper" onClick={() => setBuildType(null)} aria-label="Batal">
            <img src={ICONS.close} alt="" />
          </button>
        </div>
      )}
      {mergeMode && (
        <div className="ty-hint ty-hint--merge">
          <span>
            <b>Merge</b> — klik Lv2{' '}
            {SHOP_BY_ID[snapshot.buildings.find((b) => b.id === snapshot.mergeFrom)?.type ?? 'minimarket'].name}{' '}
            di sebelahnya
          </span>
          <button type="button" className="ty-close ty-close--paper" onClick={() => actions.cancelMerge()} aria-label="Batal">
            <img src={ICONS.close} alt="" />
          </button>
        </div>
      )}

      {snapshot.moveFrom && (
        <div className="ty-hint ty-hint--move">
          <span>
            <b>Pindah</b> — ketuk petak tujuan. Petak hijau bisa dituju.
          </span>
          <button type="button" className="ty-close ty-close--paper" onClick={() => actions.cancelMove()} aria-label="Batal">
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
            <img src={snapshot.plotTier > 1 ? ICONS.landBig : ICONS.land} alt="" />
            <h2>Lahan</h2>
          </div>
          <button type="button" className="ty-close" onClick={() => setPanel(null)} aria-label="Tutup">
            <img src={ICONS.close} alt="" />
          </button>
        </header>
        <PlotCard />
      </div>

      <aside className={`ty-info ${selected ? 'is-on' : ''}`} aria-hidden={!selected}>
        {/* The last building stays mounted so the panel has something to slide away. */}
        {shown && <BuildingInfo building={shown} open={selected !== null} />}
      </aside>
    </main>
  )
}

function Bar({ icon, value, label }: { icon: 'money' | 'served' | 'parking'; value: string; label: string }) {
  return (
    <div className="ty-stat">
      {/* The kit's stat bar has an icon socket in its left slice, so the icon is a sibling
          pinned over that socket instead of living inside the framed element. */}
      <img className="ty-stat__icon" src={ICONS[icon]} alt="" />
      <div className={`ty-bar ty-bar--${icon}`} aria-label={`${label}: ${value}`}>
        <strong>{value}</strong>
      </div>
    </div>
  )
}

/** Cap-height anchor: `y` is where the top of the capitals sits, in native panel pixels. */
const at = (y: number) => 'calc((' + y + 'px - var(--cap))*var(--s))'

type UpgradeState = 'is-locked' | 'is-ready' | 'is-poor' | 'is-merge' | 'is-armed' | 'is-max'

/**
 * Bottom info panel for the selected building, laid out like the v2 reference: identity, notes
 * and sell on the left; upgrade (or merge, or the Lv3 cap) + requirement + now/next stats on the
 * right. Everything is positioned in native panel pixels and scaled by --s, and the only font is
 * PixelMplus12 at 12px steps — hierarchy comes from colour, never from bold.
 */
/** Phones (620px and narrower) turn the info menu into a draggable bottom sheet. */
function useSheetMode() {
  const [sheet, setSheet] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 620px)')
    const sync = () => setSheet(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  return sheet
}

/** Content scale for the sheet: fills the width, but never grows past half the viewport. */
function useSheetScale() {
  const [scale, setScale] = useState(1.3)
  useEffect(() => {
    const sync = () => {
      const byWidth = window.innerWidth / 300
      const byHeight = (window.innerHeight * 0.5) / 296
      setScale(Math.max(1, Math.min(1.7, byWidth, byHeight)))
    }
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [])
  return scale
}

/** Pull down 1:1; pulling up only rubber-bands, the sheet already fits its content. */
const SHEET_ELASTIC = 0.18
const SHEET_ELASTIC_MAX = 24
/** Below this share of the viewport height the sheet dismisses itself. */
const SHEET_CLOSE_AT = 0.34

function BuildingInfo({ building, open }: { building: Building; open: boolean }) {
  const snapshot = useTycoonStore()
  const sheet = useSheetMode()
  const sheetScale = useSheetScale()
  const [sheetPx, setSheetPx] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const grab = useRef<{ id: number; y: number; h: number } | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const shop = SHOP_BY_ID[building.type]
  const view = snapshot.shops.find((entry) => entry.id === building.type)
  const index = building.level - 1
  const sameType = view?.served ?? 0
  const armed = snapshot.mergeFrom === building.id
  const moving = snapshot.moveFrom === building.id
  const merge = building.level === 2
  const maxed = building.level === 3
  const done = maxed || (merge ? armed : sameType >= GATE_UP2)

  const state: UpgradeState = maxed
    ? 'is-max'
    : merge
      ? (armed ? 'is-armed' : 'is-merge')
      : sameType < GATE_UP2
        ? 'is-locked'
        : snapshot.money < shop.upgrade
          ? 'is-poor'
          : 'is-ready'
  const pressable = state === 'is-ready' || state === 'is-merge' || state === 'is-armed'

  // The engine only refunds part of what was paid, so the panel quotes the same formula.
  const refund = (shop.buy + (building.level >= 2 ? shop.upgrade : 0)) * SELL_REFUND

  const title = maxed ? 'LEVEL MAKS' : merge ? (armed ? 'Pilih Lv2' : 'Merge ke Lv 3') : 'Upgrade ke Lv 2'
  const costText = maxed
    ? 'Sudah paling tinggi'
    : merge
      ? (armed ? 'di sebelahnya' : 'Gratis')
      : rp(shop.upgrade) + (state === 'is-poor' ? ' kurang' : '')
  const upgradeIcon = state === 'is-locked' ? ICONS.lock : state === 'is-armed' || maxed ? ICONS.check : ICONS.upgrade

  const requirement = maxed
    ? 'Semua syarat terpenuhi'
    : merge
      ? 'Tap Lv2 di sebelahnya'
      : 'Layani ' + GATE_UP2 + ' toko sejenis'
  const progress = maxed ? 1 : merge ? (armed ? 1 : 0) : Math.min(1, sameType / GATE_UP2)
  const counter = !maxed && !merge && !done ? sameType + '/' + GATE_UP2 : null

  const stats = [
    {
      icon: ICONS.money,
      now: rp(view?.effective[index] ?? 0),
      next: maxed ? null : rp(view?.effective[index + 1] ?? 0),
    },
    {
      icon: ICONS.customer,
      now: String(view?.seats[index] ?? 0),
      next: maxed ? null : String(view?.seats[index + 1] ?? 0),
    },
    {
      icon: ICONS.clock,
      now: (view?.serve[index] ?? 0) + ' dtk',
      next: maxed ? null : (view?.serve[index + 1] ?? 0) + ' dtk',
    },
  ]

  const notes: [string, string, string?][] = [
    ['Pendapatan', rp(building.earned ?? 0)],
    ['Toko ini', String(building.served ?? 0), 'dilayani'],
    ['Toko sejenis', String(sameType), 'dilayani'],
  ]

  const pressUpgrade = () => {
    if (state === 'is-ready') actions.upgrade(building.id)
    else if (state === 'is-merge') actions.startMerge(building.id)
    else if (state === 'is-armed') actions.cancelMerge()
  }

  const preview = previewStyle(building.type, building.level)
  const panelStyle: CSSProperties = {}
  if (sheet) (panelStyle as Record<string, string>)['--s'] = String(sheetScale)
  if (sheetPx !== null) panelStyle.height = sheetPx + 'px'

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!sheet || !open) return
    if ((event.target as Element).closest('button')) return
    const height = panelRef.current?.getBoundingClientRect().height ?? 0
    grab.current = { id: event.pointerId, y: event.clientY, h: height }
    setDragging(true)
    try {
      // Synthetic pointers (automation) have no active capture target.
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* ignore */
    }
  }

  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = grab.current
    if (!drag || drag.id !== event.pointerId) return
    const dy = event.clientY - drag.y
    const next = dy > 0
      ? drag.h - dy
      : drag.h + Math.min(SHEET_ELASTIC_MAX, -dy * SHEET_ELASTIC)
    setSheetPx(Math.max(96, Math.min(window.innerHeight * 0.86, next)))
  }

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = grab.current
    if (!drag || drag.id !== event.pointerId) return
    grab.current = null
    setDragging(false)
    const height = panelRef.current?.getBoundingClientRect().height ?? drag.h
    if (height < window.innerHeight * SHEET_CLOSE_AT) {
      actions.select(null)
      return
    }
    setSheetPx(null)
  }

  useEffect(() => {
    if (!open) return
    grab.current = null
    setDragging(false)
    setSheetPx(null)
  }, [open])

  return (
    <div
      ref={panelRef}
      className={`ty-info__panel${sheet ? ' is-sheet' : ''}${dragging ? ' is-dragging' : ''}`}
      style={panelStyle}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <span className="ty-info__grip" aria-hidden />
      <div className="ty-info__head">
        <span className="ty-info__name">{shop.name}</span>
        <span className="ty-info__badge">Lv {building.level}</span>
      </div>

      <div className="ty-info__portrait" style={preview.grass}>
        <span
          className="ty-info__sprite"
          style={{
            ...preview.sprite,
            ...THUMB_TINT(building.type),
            backgroundImage: `url(${THUMB(building.type, building.level)})`,
          }}
        />
      </div>

      <dl className="ty-info__notes">
        {notes.map(([label, value, unit], row) => (
          // Row tops are card-relative: the card starts at panel y=22, so labels sit at y=5/31/57.
          <div key={label} className="ty-info__note" style={{ top: at(5 + row * 26) }}>
            <dt>{label}</dt>
            <dd>
              {value}
              {unit && <span className="ty-info__unit"> {unit}</span>}
            </dd>
          </div>
        ))}
        <i className="ty-info__rule" style={{ top: 'calc(28px*var(--s))' }} />
        <i className="ty-info__rule" style={{ top: 'calc(54px*var(--s))' }} />
      </dl>

      <button type="button" className="ty-info__sell" onClick={() => actions.sell(building.id)}>
        <span>{'Jual: ' + rp(refund)}</span>
      </button>

      <button
        type="button"
        className={'ty-info__up ' + state}
        disabled={!pressable}
        onClick={pressUpgrade}
        aria-label={title + ' · ' + costText}
      >
        <span className="ty-info__upslot">
          <img className="ty-info__upicon" src={upgradeIcon} alt="" />
        </span>
        <span className="ty-info__uptitle">{title}</span>
        <span className="ty-info__cost">{costText}</span>
        <span className="ty-info__segs">
          {[0, 1, 2].map((slot) => (
            <i key={slot} className={'ty-info__seg' + (slot < building.level ? ' is-on' : '')} />
          ))}
        </span>
      </button>

      <span className="ty-info__req">{requirement}</span>
      {counter && <span className="ty-info__count">{counter}</span>}
      {done && !maxed && <img className="ty-info__done" src={ICONS.check} alt="" />}
      <span className="ty-info__track">
        <i
          className={'ty-info__fill' + (done ? ' is-done' : '')}
          style={{ width: 'calc((100% - 2px*var(--s)) * ' + Math.max(0.04, progress).toFixed(3) + ')' }}
        />
      </span>

      <div className="ty-info__stats">
        {stats.map((stat, row) => (
          <div key={stat.icon} className="ty-info__stat" style={{ top: 'calc(' + (3 + row * 16) + 'px*var(--s))' }}>
            <img src={stat.icon} alt="" />
            <span className="ty-info__statline">
              {stat.now}
              {stat.next && (
                <>
                  <span className="ty-info__arrow">→</span>
                  <span className="ty-info__next">{stat.next}</span>
                </>
              )}
            </span>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="ty-info__close"
        onClick={() => { actions.cancelMerge(); actions.select(null) }}
        aria-label="Tutup info bangunan"
      >
        <img src={ICONS.close} alt="" />
      </button>
      <button
        type="button"
        className={'ty-info__move' + (moving ? ' is-on' : '')}
        onClick={() => (moving ? actions.cancelMove() : actions.startMove(building.id))}
        aria-label={moving ? 'Batal pindah' : 'Pindah bangunan'}
        aria-pressed={moving}
      >
        <img src={ICONS.move} alt="" />
      </button>
      <span className="ty-info__movelabel">Pindah</span>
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
            className="ty-btn ty-btn--orange"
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
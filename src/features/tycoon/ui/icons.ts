/**
 * Icons from the pixel UI kit in `public/assets/UI`. They are plain files under /public,
 * so every entry is a URL and the browser caches them like any other art asset;
 * `image-rendering: pixelated` in tycoon.css keeps the pixels square when scaled.
 *
 * `upgrade` and `lock` only exist in the newer kit drop, so they are imported through Vite
 * instead of hardcoded /public paths: the build then hashes them like any other module asset.
 */
import lockArt from '../../../assets/ui/lock.png'
import upgradeArt from '../../../assets/ui/upgrade.png'

const DIR = '/assets/UI/icons'

export const ICONS = {
  money: `${DIR}/money_bundle.png`,
  served: `${DIR}/customer_served.png`,
  parking: `${DIR}/parking_p.png`,
  customer: `${DIR}/customer.png`,
  shop: `${DIR}/shop_stand.png`,
  land: `${DIR}/ground_5x5.png`,
  landBig: `${DIR}/ground_6x6.png`,
  pause: `${DIR}/pause.png`,
  play: `${DIR}/play.png`,
  speed: `${DIR}/speed.png`,
  clock: `${DIR}/clock.png`,
  move: `${DIR}/move.png`,
  close: `${DIR}/close_x.png`,
  check: `${DIR}/check.png`,
  gear: `${DIR}/gear.png`,
  upgrade: upgradeArt,
  lock: lockArt,
} as const

export type IconName = keyof typeof ICONS

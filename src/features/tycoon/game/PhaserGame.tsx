import { useEffect, useRef } from 'react'
import Phaser from 'phaser'
import { TycoonScene } from './TycoonScene'
import { engine } from '../tycoon.store'
import type { ArmId, ShopTypeId } from '../tycoon.types'

type Props = {
  buildType: ShopTypeId | null
  onCell: (cell: { arm: ArmId; slot: number }) => void
  onBuilding: (id: string) => void
}

export function PhaserGame({ buildType, onCell, onBuilding }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Phaser.Game | null>(null)
  const bridgeRef = useRef({ buildType, onCell, onBuilding })

  useEffect(() => {
    bridgeRef.current = { buildType, onCell, onBuilding }
  }, [buildType, onCell, onBuilding])

  useEffect(() => {
    const parent = containerRef.current
    if (!parent) return
    let disposed = false
    let created: Phaser.Game | null = null

    // Boot on the next tick: React's dev StrictMode mounts, unmounts and mounts again,
    // and two Phaser games racing over one parent element leaves a dead canvas on screen.
    const timer = window.setTimeout(() => {
      if (disposed) return
      const scene = new TycoonScene()
      scene.setEngine(engine)
      scene.setBridge({
        getBuildType: () => bridgeRef.current.buildType,
        onCell: (cell) => bridgeRef.current.onCell(cell),
        onBuilding: (id) => bridgeRef.current.onBuilding(id),
      })
      created = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: parent.clientWidth || 960,
        height: parent.clientHeight || 560,
        backgroundColor: '#1b2733',
        scene,
        render: { pixelArt: true, roundPixels: true },
        scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
      })
      gameRef.current = created
      // Dev-only handle so the scene can be inspected from the browser console.
      if (import.meta.env.DEV) Object.assign(window, { __game: created })
    }, 0)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      created?.destroy(true)
      gameRef.current = null
    }
  }, [])

  return <div className="tg-stage" ref={containerRef} aria-label="Peta tycoon" />
}

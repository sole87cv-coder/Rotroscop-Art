/**
 * S4 — Modo Palco: tempos 300/500 ms, swipe ≥ 60 px, safe area e conflito
 * com o bottom sheet. "Durante gravação" é coberto porque o hook só depende
 * de `enabled` — a gravação não desliga os gestos.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useStageGestures } from '../src/hooks/useStageGestures'

interface HarnessProps {
  onEnter: () => void
  onExit: () => void
  enabled?: boolean
  sheetOpen?: boolean
}

function Harness({
  onEnter,
  onExit,
  enabled = true,
  sheetOpen = false,
}: HarnessProps) {
  const { handlers, setMode } = useStageGestures({
    onEnterPalco: onEnter,
    onExitPalco: onExit,
    enabled,
    sheetOpen,
  })
  return (
    <>
      <div data-testid="stage" {...handlers} />
      <button type="button" data-testid="enter" onClick={() => setMode('palco')} />
    </>
  )
}

function startTouch(stage: HTMLElement, x = 200, y = 200): void {
  fireEvent.touchStart(stage, { touches: [{ clientX: x, clientY: y }] })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('gestos do Modo Palco (S4)', () => {
  it('entra só depois de 300 ms de toque longo', () => {
    vi.useFakeTimers()
    const onEnter = vi.fn()
    render(<Harness onEnter={onEnter} onExit={() => {}} />)
    startTouch(screen.getByTestId('stage'))

    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(onEnter).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onEnter).toHaveBeenCalledTimes(1)
  })

  it('sai só depois de 500 ms de toque longo no Palco', () => {
    vi.useFakeTimers()
    const onExit = vi.fn()
    render(<Harness onEnter={() => {}} onExit={onExit} />)
    fireEvent.click(screen.getByTestId('enter'))
    startTouch(screen.getByTestId('stage'))

    act(() => {
      vi.advanceTimersByTime(499)
    })
    expect(onExit).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('sai com swipe ≥ 60 px', () => {
    vi.useFakeTimers()
    const onExit = vi.fn()
    render(<Harness onEnter={() => {}} onExit={onExit} />)
    fireEvent.click(screen.getByTestId('enter'))
    const stage = screen.getByTestId('stage')
    startTouch(stage)
    fireEvent.touchMove(stage, { touches: [{ clientX: 261, clientY: 200 }] })

    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('sheet aberto bloqueia os gestos', () => {
    vi.useFakeTimers()
    const onEnter = vi.fn()
    render(<Harness onEnter={onEnter} onExit={() => {}} sheetOpen />)
    startTouch(screen.getByTestId('stage'))
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(onEnter).not.toHaveBeenCalled()
  })

  it('ignora toque dentro da safe area de 32 px', () => {
    vi.useFakeTimers()
    const onEnter = vi.fn()
    render(<Harness onEnter={onEnter} onExit={() => {}} />)
    startTouch(screen.getByTestId('stage'), 10, 200)
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(onEnter).not.toHaveBeenCalled()
  })
})

/**
 * Testes do S2 — controles e paletas.
 * Aceite coberto: resposta em tempo real (mutação do objeto do loop),
 * look restaurável (fábrica), persistência segura (Settings v1).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { useRef } from 'react'

import type { EffectParams } from '../src/contracts'
import { DEFAULT_EFFECT_PARAMS } from '../src/contracts'
import ParamSlider from '../src/components/ParamSlider'
import ControlsSheet from '../src/components/ControlsSheet'
import CaptureBar from '../src/components/CaptureBar'
import { useEffectControls } from '../src/hooks/useEffectControls'
import {
  SETTINGS_STORAGE_KEY,
  loadSettings,
} from '../src/settings/settingsStore'

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ParamSlider', () => {
  function setup(value = 35) {
    const onChange = vi.fn()
    const onActiveChange = vi.fn()
    render(
      <ParamSlider
        label="Água"
        value={value}
        min={0}
        max={100}
        active={false}
        onChange={onChange}
        onActiveChange={onActiveChange}
      />,
    )
    return { slider: screen.getByRole('slider', { name: 'Água' }), onChange, onActiveChange }
  }

  it('expõe valor e faixa via ARIA', () => {
    const { slider } = setup(35)
    expect(slider).toHaveAttribute('aria-valuemin', '0')
    expect(slider).toHaveAttribute('aria-valuemax', '100')
    expect(slider).toHaveAttribute('aria-valuenow', '35')
  })

  it('teclado ajusta ±1, PageUp/Down ±10 e Home/End nos extremos', () => {
    const { slider, onChange } = setup(35)
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith(36)
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenLastCalledWith(34)
    fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onChange).toHaveBeenLastCalledWith(45)
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith(0)
    fireEvent.keyDown(slider, { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith(100)
  })

  it('marca o slider como em manipulação ao usar o teclado', () => {
    const { slider, onActiveChange } = setup(35)
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(onActiveChange).toHaveBeenCalledWith(true)
    fireEvent.blur(slider)
    expect(onActiveChange).toHaveBeenCalledWith(false)
  })

  it('respeita faixa de Cores (4–16)', () => {
    const onChange = vi.fn()
    render(
      <ParamSlider
        label="Cores"
        value={8}
        min={4}
        max={16}
        active={false}
        onChange={onChange}
        onActiveChange={() => {}}
      />,
    )
    const slider = screen.getByRole('slider', { name: 'Cores' })
    fireEvent.keyDown(slider, { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith(16)
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith(4)
  })
})

describe('ControlsSheet', () => {
  function setup() {
    const props = {
      params: { ...DEFAULT_EFFECT_PARAMS },
      onNumeric: vi.fn(),
      onPalette: vi.fn(),
      onReset: vi.fn(),
    }
    render(<ControlsSheet {...props} />)
    return props
  }

  it('abre e fecha só pela alça (aria-expanded)', () => {
    setup()
    const grabber = screen.getByRole('button', { expanded: false })
    fireEvent.click(grabber)
    expect(grabber).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(grabber)
    expect(grabber).toHaveAttribute('aria-expanded', 'false')
  })

  it('vista Controles tem os seis sliders com defaults do contrato', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    expect(screen.getAllByRole('slider')).toHaveLength(6)
    expect(screen.getByRole('slider', { name: 'Intensidade do traço' })).toHaveAttribute(
      'aria-valuenow',
      '65',
    )
    expect(screen.getByRole('slider', { name: 'Cores' })).toHaveAttribute('aria-valuenow', '8')
  })

  it('campo Paleta troca para a segunda vista; selecionar persiste e volta', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    fireEvent.click(screen.getByRole('button', { name: /^Paleta/ }))
    const amber = screen.getByRole('button', { name: /Âmbar de Campo/ })
    expect(amber).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(amber)
    expect(props.onPalette).toHaveBeenCalledWith('ambar-campo')
    // voltou à vista de controles (campo Paleta de novo presente)
    expect(screen.getByRole('button', { name: /^Paleta/ })).toBeInTheDocument()
    // Vigília é a selecionada (padrão)
    expect(screen.getByRole('button', { name: /Paleta.*Vigília/ })).toBeInTheDocument()
  })

  it('Voltar retorna à vista Controles sem alterar paleta', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    fireEvent.click(screen.getByRole('button', { name: /^Paleta/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(props.onPalette).not.toHaveBeenCalled()
    expect(screen.getAllByRole('slider')).toHaveLength(6)
  })

  it('Restaurar look de fábrica chama onReset', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    fireEvent.click(screen.getByRole('button', { name: /Restaurar look de fábrica/ }))
    expect(props.onReset).toHaveBeenCalledTimes(1)
  })
})

describe('useEffectControls (resposta em tempo real + persistência)', () => {
  it('muta o objeto do loop no lugar, com clamp, e grava com debounce', () => {
    vi.useFakeTimers()
    const shared: EffectParams = { ...DEFAULT_EFFECT_PARAMS }
    const { result } = renderHook(() => {
      const ref = useRef(shared)
      return { ref, controls: useEffectControls(ref) }
    })

    act(() => result.current.controls.setNumeric('water', 120))
    // resposta imediata: MESMO objeto, valor clampado no limite do contrato
    expect(result.current.ref.current).toBe(shared)
    expect(shared.water).toBe(100)
    expect(result.current.controls.params.water).toBe(100)
    // debounce: nada gravado ainda
    expect(window.localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull()
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(loadSettings().effect.water).toBe(100)
  })

  it('reset restaura TODOS os padrões de fábrica (look restaurável)', () => {
    vi.useFakeTimers()
    const shared: EffectParams = { ...DEFAULT_EFFECT_PARAMS }
    const { result } = renderHook(() => {
      const ref = useRef(shared)
      return { ref, controls: useEffectControls(ref) }
    })

    act(() => {
      result.current.controls.setNumeric('traceIntensity', 10)
      result.current.controls.setPalette('trem-noturno')
    })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(loadSettings().effect.palette).toBe('trem-noturno')

    act(() => result.current.controls.resetToFactory())
    expect(shared).toEqual(DEFAULT_EFFECT_PARAMS)
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(loadSettings().effect).toEqual(DEFAULT_EFFECT_PARAMS)
  })
})

describe('CaptureBar (S3)', () => {
  it('esconde o botão de gravar sem suporte (regra 2: nada de botão morto)', () => {
    render(
      <CaptureBar
        state={{ status: 'ociosa' }}
        recorderSupported={false}
        onPhoto={() => {}}
        onToggleRecord={() => {}}
        onSaveLast={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: 'Foto PNG' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gravar/ })).not.toBeInTheDocument()
  })

  it('gravando: botão vira parar (aria-pressed) e o cronômetro avança até 60 s', () => {
    vi.useFakeTimers()
    const started = Date.now() - 12_000
    const { container } = render(
      <CaptureBar
        state={{
          status: 'gravando',
          startedAtMs: started,
          limitMs: 60_000,
          hasAudio: false,
        }}
        recorderSupported
        onPhoto={() => {}}
        onToggleRecord={() => {}}
        onSaveLast={() => {}}
      />,
    )
    const stop = screen.getByRole('button', { name: 'Parar gravação' })
    expect(stop).toHaveAttribute('aria-pressed', 'true')
    act(() => {
      vi.advanceTimersByTime(600)
    })
    const timer = container.querySelector('span[class*="timer"]')
    expect(timer?.textContent).toBe('12s / 60s')
    vi.useRealTimers()
  })

  it('salva: chip tocável com nome e tamanho reais que chama onSaveLast', () => {
    const onSaveLast = vi.fn()
    render(
      <CaptureBar
        state={{
          status: 'salva',
          kind: 'video',
          filename: 'rotroscop-20261129-200509.mp4',
          mime: 'video/mp4',
          bytes: 3_145_728,
        }}
        recorderSupported
        onPhoto={() => {}}
        onToggleRecord={() => {}}
        onSaveLast={onSaveLast}
      />,
    )
    // o arquivo NÃO se salva sozinho: precisa do toque (ativação no Android)
    const chip = screen.getByRole('button', { name: 'Salvar rotroscop-20261129-200509.mp4' })
    expect(chip).toHaveTextContent('3.0 MB')
    fireEvent.click(chip)
    expect(onSaveLast).toHaveBeenCalledTimes(1)
  })
})

describe('settingsStore (retorno seguro)', () => {
  it('JSON corrompido volta aos padrões sem lançar', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, '{isso não é json')
    expect(loadSettings().effect).toEqual(DEFAULT_EFFECT_PARAMS)
  })

  it('valores fora de faixa são clampados na leitura', () => {
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: 1, effect: { ...DEFAULT_EFFECT_PARAMS, water: 999, colorLevels: 2 } }),
    )
    const s = loadSettings()
    expect(s.effect.water).toBe(100)
    expect(s.effect.colorLevels).toBe(4)
  })
})

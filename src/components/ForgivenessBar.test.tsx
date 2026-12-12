// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ForgivenessBar from './ForgivenessBar'

describe('ForgivenessBar', () => {
  it('là progressbar 0..100 với aria-valuenow = điểm', () => {
    render(<ForgivenessBar turnsUsed={0} score={45} emotion="angry" />)
    const bar = screen.getByRole('progressbar', { name: /điểm tha thứ/i })
    expect(bar).toHaveAttribute('aria-valuenow', '45')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
    expect(screen.getByText('45')).toBeInTheDocument()
  })

  it('màu lấy theo emotion truyền vào (từ response), không tự chia ngưỡng theo điểm', () => {
    const { rerender } = render(<ForgivenessBar turnsUsed={0} score={45} emotion="sulky" />)
    expect(screen.getByTestId('bar-fill')).toHaveClass('bg-emotion-sulky')
    rerender(<ForgivenessBar turnsUsed={0} score={45} emotion="happy" />)
    expect(screen.getByTestId('bar-fill')).toHaveClass('bg-emotion-happy')
  })

  it('delta dương hiện "+15" màu xanh', () => {
    render(<ForgivenessBar turnsUsed={0} score={45} emotion="angry" delta={15} deltaKey={1} />)
    expect(screen.getByText('+15')).toHaveClass('bg-emotion-happy')
  })

  it('delta âm hiện "−10" màu đỏ', () => {
    render(<ForgivenessBar turnsUsed={0} score={20} emotion="angry" delta={-10} deltaKey={2} />)
    expect(screen.getByText('−10')).toHaveClass('bg-emotion-furious')
  })

  it('chưa có delta thì không hiện badge', () => {
    render(<ForgivenessBar turnsUsed={0} score={30} emotion="angry" />)
    expect(screen.queryByText(/^[+−]\d+$/)).not.toBeInTheDocument()
  })

  it('badge delta nằm cùng dòng với số điểm, không đè lên số khi điểm cao', () => {
    render(<ForgivenessBar turnsUsed={0} score={75} emotion="softening" delta={15} deltaKey={2} />)
    const badge = screen.getByText('+15')
    expect(badge).not.toHaveClass('absolute')
    expect(badge.closest('[data-testid="score-row"]')).toHaveTextContent('75/100')
  })
})

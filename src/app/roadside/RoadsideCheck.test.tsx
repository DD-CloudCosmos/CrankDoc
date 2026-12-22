import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RoadsideCheck } from './RoadsideCheck'

function parked() { fireEvent.click(screen.getByRole('radio', { name: /yes, i am safely parked/i })) }

describe('RoadsideCheck', () => {
  it('does not present diagnosis before a parked confirmation and explicit no-red-flag answer', () => {
    render(<RoadsideCheck />)
    expect(screen.getByText('Do not use this while riding.')).toBeInTheDocument()
    expect(screen.queryByRole('link', {name:'Browse parked diagnostic guides'})).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', {name:/close to a traffic lane/i}))
    expect(screen.getByRole('heading', {name:'Get to a place of safety first'})).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    parked()
    expect(screen.queryByRole('link', {name:'Browse parked diagnostic guides'})).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', {name:'None of these symptoms observed'}))
    expect(screen.getByRole('link', {name:'Browse parked diagnostic guides'})).toHaveAttribute('href','/diagnose')
    expect(screen.getByText(/does not establish roadworthiness/)).toBeInTheDocument()
  })
  it('prioritizes emergency, does not recommend diagnosing with serious symptoms, and resets', () => {
    render(<RoadsideCheck />)
    parked()
    fireEvent.click(screen.getByRole('checkbox', {name:/Braking, tyre/}))
    expect(screen.getByRole('heading', {name:'Do not ride. Arrange recovery or inspection.'})).toBeInTheDocument()
    expect(screen.getByRole('checkbox', {name:'None of these symptoms observed'})).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', {name:/Someone is injured/}))
    expect(screen.getByRole('heading', {name:'Emergency: seek help now'})).toBeInTheDocument()
    expect(screen.queryByRole('link', {name:'Browse parked diagnostic guides'})).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', {name:'Start over'}))
    expect(screen.getByRole('heading', {name:'Answer the questions above'})).toBeInTheDocument()
  })
})

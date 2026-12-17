
// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from '@/lib/use-debounce'

afterEach(() => {
    vi.useRealTimers()
})

describe('useDebouncedValue', () => {
    it('returns the initial value immediately', () => {
        vi.useFakeTimers()

        const { result } = renderHook(() => useDebouncedValue('first'))

        expect(result.current).toBe('first')
    })

    it('updates the value after the delay', () => {
        vi.useFakeTimers()

        const { result, rerender } = renderHook(
            ({ value }) => useDebouncedValue(value, 400),
            { initialProps: { value: 'first' } },
        )

        rerender({ value: 'second' })

        expect(result.current).toBe('first')

        act(() => {
            vi.advanceTimersByTime(399)
        })

        expect(result.current).toBe('first')

        act(() => {
            vi.advanceTimersByTime(1)
        })

        expect(result.current).toBe('second')
    })

    it('cancels the previous timer when the value changes', () => {
        vi.useFakeTimers()

        const { result, rerender } = renderHook(
            ({ value }) => useDebouncedValue(value, 400),
            { initialProps: { value: 'first' } },
        )

        act(() => {
            vi.advanceTimersByTime(200)
        })

        rerender({ value: 'second' })

        act(() => {
            vi.advanceTimersByTime(200)
        })

        expect(result.current).toBe('first')

        act(() => {
            vi.advanceTimersByTime(200)
        })

        expect(result.current).toBe('second')
    })

    it('uses the default delay of 400ms', () => {
        vi.useFakeTimers()

        const { result, rerender } = renderHook(
            ({ value }) => useDebouncedValue(value),
            { initialProps: { value: 1 } },
        )

        rerender({ value: 2 })

        act(() => {
            vi.advanceTimersByTime(399)
        })

        expect(result.current).toBe(1)

        act(() => {
            vi.advanceTimersByTime(1)
        })

        expect(result.current).toBe(2)
    })
})

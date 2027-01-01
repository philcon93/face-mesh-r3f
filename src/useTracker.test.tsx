import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, renderHook } from 'vitest-browser-react'
import { useTracker } from './useTracker'

afterEach(async () => {
  await cleanup()
  vi.restoreAllMocks()
})

it('prepares the scene only after Start and releases a late camera if preparation fails', async () => {
  const prepareScene = vi.fn(async () => {
    throw new Error('Scene unavailable')
  })
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
    .mockRejectedValueOnce(new Error('Permission denied'))
  const { result } = await renderHook(() => useTracker(prepareScene))

  expect(getUserMedia).not.toHaveBeenCalled()
  expect(prepareScene).not.toHaveBeenCalled()

  await result.current.start()
  await expect.poll(() => result.current.state).toEqual({ status: 'error', message: 'Permission denied' })
  expect(prepareScene).toHaveBeenCalledTimes(1)

  // Synthetic track, no actual camera or interval. Delay permission until after
  // preparation has already rejected, then verify the acquired track is stopped.
  const stream = document.createElement('canvas').captureStream(0)
  let grant!: (stream: MediaStream) => void
  getUserMedia.mockReturnValueOnce(new Promise<MediaStream>((resolve) => { grant = resolve }))
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  try {
    const starting = result.current.start()
    await expect.poll(() => prepareScene.mock.calls.length).toBe(2)
    grant(stream)
    await starting
    await expect.poll(() => result.current.state).toEqual({ status: 'error', message: 'Scene unavailable' })
    expect(prepareScene).toHaveBeenCalledTimes(2)
    expect(stream.getTracks()[0].readyState).toBe('ended')
  } finally {
    grant(stream)
    stream.getTracks().forEach((track) => track.stop())
  }
})

import { useEffect, useRef } from 'react'

export function WebcamPreview({ source }: { source: HTMLVideoElement }) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (ref.current) ref.current.srcObject = source.srcObject
  }, [source])

  return <video ref={ref} className="preview" autoPlay muted playsInline />
}

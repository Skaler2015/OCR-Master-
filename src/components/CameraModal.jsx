import React, { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { X, Aperture } from 'lucide-react'

export default function CameraModal({ onClose }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [error, setError] = useState(null)
  const addCanvasPage = useStore((s) => s.addCanvasPage)

  useEffect(() => {
    let active = true
    navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
      })
      .catch(() => setError('No camera available, or permission was denied.'))
    return () => {
      active = false
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const capture = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    addCanvasPage(`Camera ${new Date().toLocaleTimeString()}.jpg`, canvas, 'camera')
    onClose()
  }

  return (
    <div className="modalBackdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modalHead">
          <h3>Camera import</h3>
          <button className="iconBtn" onClick={onClose}><X size={18} /></button>
        </div>
        {error
          ? <p className="muted" style={{ padding: 24 }}>{error}</p>
          : <video ref={videoRef} autoPlay playsInline className="cameraFeed" />}
        <div className="modalFoot">
          <button className="btn primary" onClick={capture} disabled={!!error}>
            <Aperture size={16} /> Capture page
          </button>
        </div>
      </div>
    </div>
  )
}

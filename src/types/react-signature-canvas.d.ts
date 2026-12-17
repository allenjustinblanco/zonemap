declare module 'react-signature-canvas' {
  import type { Component } from 'react'

  export default class SignatureCanvas extends Component<{
    penColor?: string
    canvasProps?: React.CanvasHTMLAttributes<HTMLCanvasElement>
    onEnd?: () => void
  }> {
    clear(): void
    isEmpty(): boolean
    toDataURL(type?: string, encoderOptions?: number): string
  }
}

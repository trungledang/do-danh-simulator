import { useEffect, useRef, useState } from 'react'
import { loadGoogleIdentity } from '../../lib/googleIdentity'

interface Props {
  clientId: string
  onCredential: (credential: string) => void
}

const MAX_WIDTH = 400 // giới hạn của Google

/** Nút do chính Google vẽ (quy định của họ), chỉ chỉnh được cỡ, bo góc và ngôn ngữ. */
export default function GoogleButton({ clientId, onCredential }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef(onCredential)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    onCredentialRef.current = onCredential
  })

  useEffect(() => {
    let isGone = false
    loadGoogleIdentity()
      .then((google) => {
        const box = boxRef.current
        if (isGone || !box) return
        google.initialize({ client_id: clientId, callback: ({ credential }) => onCredentialRef.current(credential) })
        box.replaceChildren()
        google.renderButton(box, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'signin_with',
          locale: 'vi',
          width: Math.min(box.clientWidth || MAX_WIDTH, MAX_WIDTH),
        })
      })
      .catch(() => {
        if (!isGone) setHasFailed(true)
      })
    return () => {
      isGone = true
    }
  }, [clientId])

  if (hasFailed)
    return <p className="text-center text-sm text-ink-muted">Không tải được nút Google, bạn vẫn đăng nhập bằng email được.</p>
  return <div ref={boxRef} data-testid="google-button" className="flex min-h-11 w-full justify-center" />
}

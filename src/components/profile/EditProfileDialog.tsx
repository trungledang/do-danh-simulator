import { useState, type FormEvent } from 'react'
import { displayNameError } from '../../../shared/account'
import { ACCOUNT, type Me } from '../../../shared/contract'
import { updateProfile } from '../../lib/api'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import AvatarPicker from '../auth/AvatarPicker'
import TextField from '../auth/TextField'
import Dialog from '../Dialog'

interface Props {
  user: Me
  onSaved: (user: Me) => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function EditProfileDialog({ user, onSaved, onClose, onSessionExpired }: Props) {
  const [displayName, setDisplayName] = useState(user.displayName)
  const [avatar, setAvatar] = useState(user.avatar)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (isSaving) return
    const badName = displayNameError(displayName)
    if (badName) return setError(badName)
    setIsSaving(true)
    try {
      onSaved((await updateProfile({ displayName, avatar })).user)
    } catch (err) {
      setIsSaving(false)
      if (hasStatus(err, 401)) onSessionExpired()
      else setError(errorMessage(err))
    }
  }

  return (
    <Dialog title="Sửa hồ sơ" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-5">
        <TextField
          label="Tên hiển thị"
          autoComplete="nickname"
          maxLength={ACCOUNT.NAME_MAX}
          value={displayName}
          onChange={(value) => {
            setDisplayName(value)
            setError('')
          }}
          error={error}
        />
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <div className="flex flex-col gap-1">
          <button type="submit" disabled={isSaving} className={PRIMARY_BUTTON}>
            {isSaving ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </button>
          <button type="button" onClick={onClose} className={TEXT_BUTTON}>
            Không sửa nữa
          </button>
        </div>
      </form>
    </Dialog>
  )
}

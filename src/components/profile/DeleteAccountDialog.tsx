import { deleteAccount } from '../../lib/api'
import { DANGER_BUTTON } from '../../lib/buttonStyles'
import { uiText } from '../../i18n'
import { useUiLang } from '../../lib/uiLang'
import IdentityDialog from './IdentityDialog'

interface Props {
  googleClientId?: string
  onDeleted: () => void
  onClose: () => void
  onSessionExpired: () => void
}

export default function DeleteAccountDialog({ onDeleted, ...rest }: Props) {
  const t = uiText(useUiLang()).account.profile
  return (
    <IdentityDialog
      {...rest}
      title={t.deleteTitle}
      submitLabel={t.deleteSubmit}
      submittingLabel={t.deleting}
      submitStyle={DANGER_BUTTON}
      cancelLabel={t.keepAccount}
      googleLabel={t.deleteGoogle}
      onSubmit={async (proof) => {
        await deleteAccount(proof)
        onDeleted()
      }}
    >
      <p className="text-base text-ink-muted">{t.deleteWarning}</p>
    </IdentityDialog>
  )
}

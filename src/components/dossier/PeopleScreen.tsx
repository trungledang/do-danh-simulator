import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Dossier, RehearsalChannel, RehearsalGoal, RehearsalMode, RehearsalState } from '../../../shared/contract'
import { fill, labText, practiceText, uiText } from '../../i18n'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, SECONDARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { dossierToInput, emptyDossier } from '../../lib/dossierForm'
import { createDossier, deleteDossier, listDossiers, startRehearsal, updateDossier } from '../../lib/rehearsalApi'
import ConfirmDialog from '../ConfirmDialog'
import ScreenHeader from '../ScreenHeader'
import ChannelPicker from '../practice/ChannelPicker'
import GoalPicker from '../practice/GoalPicker'
import ModePicker from '../practice/ModePicker'
import DossierEditorSheet from './DossierEditorSheet'
import { useUiLang } from '../../lib/uiLang'

interface Props {
  onBack: () => void
  /** phiên tập vừa tạo từ hồ sơ */
  onStarted: (state: RehearsalState) => void
  /** 401: phiên đăng nhập đã hết */
  onSessionExpired: () => void
  /** W4: cách tập chọn sẵn, lấy từ cài đặt "Cách tập mặc định" */
  defaultMode?: RehearsalMode
  /** nút ⚙️ ở góc phải (W4: tới Panic Clear trong 2 lần chạm) */
  settingsButton?: ReactNode
  /** v3.0 W4: mở sổ tay lọc theo người này */
  onOpenNotes?: (dossier: Dossier) => void
}

type ListState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; dossiers: Dossier[] }
type Editing = { kind: 'new' } | { kind: 'edit'; dossier: Dossier }

/** "Người quen của bạn": hồ sơ đã lưu (chỉ khi đăng nhập), sửa trong Sheet, tập với từng người. */
export default function PeopleScreen({ onBack, onStarted, onSessionExpired, defaultMode = 'ranked', settingsButton, onOpenNotes }: Props) {
  const uiLang = useUiLang()
  const text = practiceText(uiLang)
  const lab = labText(uiLang)
  const dict = uiText(uiLang)
  const t = dict.practiceUi.people
  const [list, setList] = useState<ListState>({ kind: 'loading' })
  const [editing, setEditing] = useState<Editing | null>(null)
  const [toDelete, setToDelete] = useState<Dossier | null>(null)
  const [goalType, setGoalType] = useState<RehearsalGoal>('apology')
  const [mode, setMode] = useState<RehearsalMode>(defaultMode)
  const [channel, setChannel] = useState<RehearsalChannel>('chat')
  const [startingId, setStartingId] = useState<string | null>(null)
  const [alert, setAlert] = useState('')

  const handleError = useCallback(
    (err: unknown) => {
      if (hasStatus(err, 401)) onSessionExpired()
      else setAlert(errorMessage(err))
    },
    [onSessionExpired],
  )

  const fetchList = useCallback(() => {
    listDossiers().then(
      (res) => setList({ kind: 'ready', dossiers: res.dossiers }),
      (err: unknown) => {
        if (hasStatus(err, 401)) onSessionExpired()
        else setList({ kind: 'error', message: errorMessage(err) })
      },
    )
  }, [onSessionExpired])
  useEffect(fetchList, [fetchList])
  const retry = () => {
    setList({ kind: 'loading' })
    fetchList()
  }

  const dossiers = list.kind === 'ready' ? list.dossiers : []
  const replace = (next: Dossier[]) => setList({ kind: 'ready', dossiers: next })

  async function save(input: Parameters<typeof createDossier>[0]) {
    try {
      if (editing?.kind === 'edit') {
        const { dossier } = await updateDossier(editing.dossier.id, input)
        replace([dossier, ...dossiers.filter((d) => d.id !== dossier.id)]) // mới sửa lên đầu, như server
      } else {
        const { dossier } = await createDossier(input)
        replace([dossier, ...dossiers])
      }
      setEditing(null)
    } catch (err) {
      if (hasStatus(err, 401)) return onSessionExpired()
      throw err // sheet giữ nguyên nội dung và hiện lỗi
    }
  }

  async function remove(dossier: Dossier) {
    setToDelete(null)
    setAlert('')
    try {
      await deleteDossier(dossier.id)
      replace(dossiers.filter((d) => d.id !== dossier.id))
    } catch (err) {
      handleError(err)
    }
  }

  async function practice(dossier: Dossier) {
    setAlert('')
    setStartingId(dossier.id)
    try {
      onStarted(await startRehearsal({ dossierId: dossier.id, mode, channel, ...(goalType !== 'apology' && { goalType }) }))
    } catch (err) {
      handleError(err)
      setStartingId(null)
    }
  }

  const meta = (d: Dossier) => [d.roleOrJob, d.age ? fill(dict.common.age, { age: d.age }) : null, text.difficulties[d.reasonDifficulty]].filter(Boolean).join(' · ')

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 px-4 py-4">
      <ScreenHeader title={t.title} backLabel={dict.common.backToPicker} onBack={onBack} action={settingsButton} />
      <p className="text-base text-ink-muted">{t.intro}</p>

      <button type="button" onClick={() => setEditing({ kind: 'new' })} className={SECONDARY_BUTTON}>
        {t.add}
      </button>

      {alert && (
        <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
          ⚠️ {alert}
        </p>
      )}

      {list.kind === 'loading' && (
        <div role="status" aria-label={t.loading} className="flex flex-col gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-32 rounded-card bg-surface-high motion-safe:animate-pulse" />
          ))}
        </div>
      )}

      {list.kind === 'error' && (
        <div className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center shadow-card">
          <p role="alert" className="text-base text-danger">
            😵 {list.message}
          </p>
          <button type="button" onClick={retry} className={PRIMARY_BUTTON}>
            {dict.common.retry}
          </button>
        </div>
      )}

      {list.kind === 'ready' && dossiers.length === 0 && (
        <p className="rounded-card bg-card p-6 text-center text-base text-ink-muted shadow-card">
          {t.empty}
        </p>
      )}

      {dossiers.length > 0 && (
        <>
          <GoalPicker value={goalType} onChange={setGoalType} />
          <ModePicker value={mode} onChange={setMode} />
          <ChannelPicker value={channel} onChange={setChannel} />
          <ul aria-label={t.list} className="flex flex-col gap-3">
            {dossiers.map((d) => (
              <li key={d.id} className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-input bg-primary-soft text-2xl">
                    {d.avatar || '🙂'}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="text-base font-semibold break-words text-ink">{d.name}</h2>
                    {meta(d) && <p className="text-sm text-ink-muted">{meta(d)}</p>}
                    {d.defaultReason && <p className="line-clamp-2 text-sm text-ink">{fill(t.upsetAbout, { reason: d.defaultReason })}</p>}
                    {d.hasSecretWish && d.secretWish === null && <p className="text-sm text-ink-muted">{t.hiddenWish}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void practice(d)}
                    disabled={startingId !== null}
                    aria-label={fill(t.practiceWith, { name: d.name })}
                    className={`${PRIMARY_BUTTON} flex-1`}
                  >
                    {startingId === d.id ? dict.common.openingRehearsal : t.practice}
                  </button>
                  <button type="button" onClick={() => setEditing({ kind: 'edit', dossier: d })} aria-label={fill(t.editName, { name: d.name })} className={TEXT_BUTTON}>
                    {dict.common.edit}
                  </button>
                  <button type="button" onClick={() => setToDelete(d)} aria-label={fill(t.deleteName, { name: d.name })} className={TEXT_BUTTON}>
                    {dict.common.delete}
                  </button>
                  {onOpenNotes && (
                    <button
                      type="button"
                      onClick={() => onOpenNotes(d)}
                      aria-label={fill(lab.notebook.dossierEntryAria, { name: d.name })}
                      className={TEXT_BUTTON}
                    >
                      📒 {lab.notebook.dossierEntry}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing && (
        <DossierEditorSheet
          title={editing.kind === 'new' ? t.newTitle : fill(t.editTitle, { name: editing.dossier.name })}
          initial={editing.kind === 'new' ? emptyDossier() : dossierToInput(editing.dossier)}
          hasHiddenWish={editing.kind === 'edit' && editing.dossier.hasSecretWish && editing.dossier.secretWish === null}
          isNew={editing.kind === 'new'}
          submitLabel={editing.kind === 'new' ? t.saveNew : t.saveEdit}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title={fill(t.deleteTitle, { name: toDelete.name })}
          description={t.deleteDescription}
          confirmLabel={t.deleteConfirm}
          cancelLabel={t.deleteCancel}
          onConfirm={() => void remove(toDelete)}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  )
}

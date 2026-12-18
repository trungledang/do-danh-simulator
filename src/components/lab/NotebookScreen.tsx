import { useCallback, useEffect, useId, useState } from 'react'
import type { Dossier, Note, NoteInput } from '../../../shared/contract'
import { fill, labText, type UiLang } from '../../i18n'
import { errorMessage, hasStatus } from '../../lib/apiError'
import { PRIMARY_BUTTON, SECONDARY_BUTTON, TEXT_BUTTON } from '../../lib/buttonStyles'
import { createNote, deleteNote, listNotes, updateNote } from '../../lib/labApi'
import { listDossiers } from '../../lib/rehearsalApi'
import ConfirmDialog from '../ConfirmDialog'
import ScreenHeader from '../ScreenHeader'
import NoteEditorSheet from './NoteEditorSheet'

interface Props {
  /** sổ tay chỉ có khi đã đăng nhập; khách thấy lời mời đăng nhập, không có nút giả */
  embedded?: boolean
  isLoggedIn: boolean
  uiLang?: UiLang
  /** mở từ một hồ sơ người quen: lọc sẵn theo người đó */
  dossierId?: string
  onBack: () => void
  onSignIn: () => void
  /** 401: phiên đăng nhập đã hết */
  onSessionExpired: () => void
}

type ListState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; notes: Note[] }
type Editing = { kind: 'new' } | { kind: 'edit'; note: Note }

/** Sổ tay cá nhân (v3.0 W4, F66): câu hay, thẻ chiêu đã ghim, ghi chú cho từng người quen. */
export default function NotebookScreen({ embedded, isLoggedIn, uiLang = 'vi', dossierId, onBack, onSignIn, onSessionExpired }: Props) {
  const t = labText(uiLang)
  const n = t.notebook
  const [filter, setFilter] = useState(dossierId ?? '')
  const [list, setList] = useState<ListState>({ kind: 'loading' })
  const [dossiers, setDossiers] = useState<Dossier[]>([])
  const [editing, setEditing] = useState<Editing | null>(null)
  const [toDelete, setToDelete] = useState<Note | null>(null)
  const [alert, setAlert] = useState('')
  const filterId = useId()

  const fetchNotes = useCallback(
    (onDone: (next: ListState) => void) => {
      listNotes(filter || undefined).then(
        (res) => onDone({ kind: 'ready', notes: res.notes }),
        (err: unknown) => {
          if (hasStatus(err, 401)) onSessionExpired()
          else onDone({ kind: 'error', message: errorMessage(err) })
        },
      )
    },
    [filter, onSessionExpired],
  )

  useEffect(() => {
    if (!isLoggedIn) return
    let isStale = false
    fetchNotes((next) => {
      if (!isStale) setList(next)
    })
    return () => {
      isStale = true
    }
  }, [isLoggedIn, fetchNotes])

  useEffect(() => {
    if (!isLoggedIn) return
    let isStale = false
    listDossiers().then(
      (res) => {
        if (!isStale) setDossiers(res.dossiers)
      },
      () => {}, // không đọc được người quen thì vẫn dùng sổ tay được, chỉ không lọc theo người
    )
    return () => {
      isStale = true
    }
  }, [isLoggedIn])

  function changeFilter(next: string) {
    setFilter(next)
    setList({ kind: 'loading' })
  }

  function retry() {
    setList({ kind: 'loading' })
    fetchNotes(setList)
  }

  const notes = list.kind === 'ready' ? list.notes : []
  const nameOf = (id?: string | null) => (id ? dossiers.find((d) => d.id === id)?.name : undefined)
  const filterName = nameOf(filter)

  async function save(input: NoteInput) {
    try {
      const { note } =
        editing?.kind === 'edit' ? await updateNote(editing.note.id, input) : await createNote(input)
      const rest = notes.filter((x) => x.id !== note.id)
      const isShown = !filter || note.dossierId === filter
      setList({ kind: 'ready', notes: isShown ? [note, ...rest] : rest }) // mới sửa lên đầu, như server
      setEditing(null)
    } catch (err) {
      if (hasStatus(err, 401)) return onSessionExpired()
      if (hasStatus(err, 409)) throw new Error(t.common.notebookFull)
      throw err // sheet giữ nguyên nội dung và hiện lỗi
    }
  }

  async function remove(note: Note) {
    setToDelete(null)
    setAlert('')
    try {
      await deleteNote(note.id)
    } catch (err) {
      if (hasStatus(err, 401)) return onSessionExpired()
      if (!hasStatus(err, 404)) return setAlert(errorMessage(err)) // 404: đã xoá ở nơi khác, bỏ khỏi danh sách luôn
    }
    setList({ kind: 'ready', notes: notes.filter((x) => x.id !== note.id) })
  }

  if (!isLoggedIn) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 px-4 py-4">
        <ScreenHeader title={n.title} backLabel={n.back} onBack={onBack} />
        <section aria-labelledby="notebook-guest" className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center shadow-card">
          <span aria-hidden="true" className="text-4xl">
            📒
          </span>
          <h2 id="notebook-guest" className="text-xl font-bold text-ink">
            {n.guestTitle}
          </h2>
          <p className="text-base text-ink-muted">{n.guestBody}</p>
          <button type="button" onClick={onSignIn} className={PRIMARY_BUTTON}>
            {n.signIn}
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className={embedded ? 'flex flex-col gap-5' : 'mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 px-4 py-4'}>
      {!embedded && <ScreenHeader title={n.title} backLabel={n.back} onBack={onBack} />}
      <p className="text-base text-ink-muted">{filterName ? fill(n.forDossier, { name: filterName }) : n.intro}</p>

      {dossiers.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={filterId} className="text-base font-semibold text-ink">
            {n.filter}
          </label>
          <select
            id={filterId}
            value={filter}
            onChange={(e) => changeFilter(e.target.value)}
            className="min-h-12 w-full rounded-input border-2 border-field bg-card px-4 text-base text-ink outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary-soft"
          >
            <option value="">{n.all}</option>
            {dossiers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.avatar ? `${d.avatar} ${d.name}` : d.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <button type="button" onClick={() => setEditing({ kind: 'new' })} className={SECONDARY_BUTTON}>
        {n.add}
      </button>

      {alert && (
        <p role="alert" className="rounded-card bg-emotion-furious-soft px-4 py-3 text-sm font-semibold text-emotion-furious">
          ⚠️ {alert}
        </p>
      )}

      {list.kind === 'loading' && (
        <div role="status" aria-label={n.loading} className="flex flex-col gap-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 rounded-card bg-surface-high motion-safe:animate-pulse" />
          ))}
        </div>
      )}

      {list.kind === 'error' && (
        <div className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center shadow-card">
          <p role="alert" className="text-base text-danger">
            😵 {list.message}
          </p>
          <button type="button" onClick={retry} className={PRIMARY_BUTTON}>
            {t.common.retry}
          </button>
        </div>
      )}

      {list.kind === 'ready' && notes.length === 0 && (
        <p className="rounded-card bg-card p-6 text-center text-base text-ink-muted shadow-card">
          {filterName ? fill(n.emptyForDossier, { name: filterName }) : n.empty}
        </p>
      )}

      {notes.length > 0 && (
        <ul aria-label={n.title} className="flex flex-col gap-3 pb-6">
          {notes.map((note) => {
            const about = nameOf(note.dossierId)
            const titleId = `note-${note.id}`
            return (
              <li key={note.id}>
                <article aria-labelledby={titleId} className="flex flex-col gap-2 rounded-card bg-card p-4 shadow-card">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-chip bg-primary-soft px-2.5 py-0.5 font-semibold text-ink">{t.noteKinds[note.kind] ?? note.kind}</span>
                    {about && <span className="text-ink-muted">{fill(n.about, { name: about })}</span>}
                  </div>
                  <h2 id={titleId} className="text-base font-semibold break-words text-ink">
                    {note.title}
                  </h2>
                  <p className="text-base break-words whitespace-pre-wrap text-ink">{note.content}</p>
                  {note.tags.length > 0 && (
                    <ul aria-label={n.tags} className="flex flex-wrap gap-1.5">
                      {note.tags.map((tag) => (
                        <li key={tag} className="rounded-chip bg-surface-high px-2.5 py-0.5 text-sm text-ink">
                          #{tag}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setEditing({ kind: 'edit', note })} aria-label={fill(n.editAria, { title: note.title })} className={TEXT_BUTTON}>
                      {n.edit}
                    </button>
                    <button type="button" onClick={() => setToDelete(note)} aria-label={fill(n.deleteAria, { title: note.title })} className={TEXT_BUTTON}>
                      {n.delete}
                    </button>
                  </div>
                </article>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <NoteEditorSheet
          title={editing.kind === 'new' ? n.newTitle : n.editTitle}
          initial={
            editing.kind === 'edit'
              ? { kind: editing.note.kind, title: editing.note.title, content: editing.note.content, tags: editing.note.tags, dossierId: editing.note.dossierId ?? null }
              : { kind: 'insight', title: '', content: '', tags: [], dossierId: filter || null }
          }
          dossiers={dossiers}
          submitLabel={editing.kind === 'new' ? n.create : n.saveChanges}
          uiLang={uiLang}
          onSubmit={save}
          onClose={() => setEditing(null)}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title={n.deleteTitle}
          description={n.deleteBody}
          confirmLabel={n.deleteConfirm}
          cancelLabel={n.deleteCancel}
          onConfirm={() => void remove(toDelete)}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  )
}

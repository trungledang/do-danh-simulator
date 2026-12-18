import type { AutopsyVerdict, NoteKind, PsychPrinciple, RehearsalGoal } from '../../shared/contract'

/**
 * Chữ của phòng phân tích tâm lý (v3.0 W4, F66): thẻ chiêu, phân tích sau trận, sổ tay, công cụ trong phòng tập.
 * Tách file riêng để từ điển chính (types.ts, vi.ts, en.ts) chỉ thêm một dòng `lab`.
 * Chuỗi có {tên} thì thay bằng fill() trong src/i18n/index.ts.
 */
export interface LabDictionary {
  principles: Record<PsychPrinciple, string>
  goals: Record<RehearsalGoal, string>
  /** nhãn kèm ký hiệu, không chỉ dựa vào màu */
  verdicts: Record<AutopsyVerdict, { icon: string; label: string }>
  noteKinds: Record<NoteKind, string>
  common: {
    copy: string
    copied: string
    copyFailed: string
    retry: string
    saveToNotebook: string
    saved: string
    sessionExpired: string
    notebookFull: string
  }
  tools: {
    label: string
    open: string
    title: string
    playbook: string
    playbookHint: string
    autopsy: string
    autopsyHint: string
    autopsyNeedsTurn: string
  }
  playbook: {
    title: string
    entryTitle: string
    entryHint: string
    intro: string
    bad: string
    good: string
    mechanism: string
    tryIt: string
    /** {title} */
    tryItAria: string
    starting: string
    pin: string
    /** {title} */
    pinAria: string
    pinned: string
    tipTitle: string
    tipDismiss: string
    leaveTitle: string
    leaveSaved: string
    leaveUnsaved: string
    leaveConfirm: string
    leaveCancel: string
  }
  autopsy: {
    title: string
    open: string
    loading: string
    keyLesson: string
    partial: string
    /** {n} */
    turn: string
    principle: string
    why: string
    rewrite: string
    /** {n} */
    saveAria: string
    empty: string
  }
  notebook: {
    title: string
    entryTitle: string
    entryHint: string
    back: string
    intro: string
    guestTitle: string
    guestBody: string
    signIn: string
    loading: string
    empty: string
    /** {name} */
    emptyForDossier: string
    /** {name} */
    forDossier: string
    filter: string
    all: string
    add: string
    newTitle: string
    editTitle: string
    kind: string
    noteTitle: string
    content: string
    tags: string
    tagsHint: string
    dossier: string
    noDossier: string
    create: string
    saveChanges: string
    edit: string
    delete: string
    /** {title} */
    editAria: string
    /** {title} */
    deleteAria: string
    deleteTitle: string
    deleteBody: string
    deleteConfirm: string
    deleteCancel: string
    titleRequired: string
    contentRequired: string
    /** {name} */
    about: string
    dossierEntry: string
    /** {name} */
    dossierEntryAria: string
  }
}

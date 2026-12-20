import { useEffect, useId, useState, type ReactNode } from "react";
import type { Scenario } from "../../shared/contract";
import type { ChatLang, Difficulty, RehearsalChannel } from "../../shared/contract";
import { getScenarios } from "../lib/api";
import { PRIMARY_BUTTON } from "../lib/buttonStyles";
import { useDictionary, useUiLang } from "../lib/uiLang";
import ChoiceGroup from "./settings/ChoiceGroup";

const DIFFICULTY_CHIP = {
  easy: "bg-emotion-happy-soft text-emotion-happy",
  medium: "bg-emotion-angry-soft text-emotion-angry",
  hard: "bg-emotion-furious-soft text-emotion-furious",
} as const;

interface Props {
  onSelect: (scenario: Scenario) => void;
  /** góc phải trên: nút Đăng nhập hoặc avatar */
  playerBadge?: ReactNode;
  /** nút ⚙️, cạnh góc người chơi */
  settingsButton?: ReactNode;
  /** độ khó mặc định trong cài đặt; null = theo nhân vật */
  defaultLevel?: Difficulty | null;
  /** ván đang dở, nằm trên danh sách */
  resumeCard?: ReactNode;
  /** v3.0 W2: lối vào phòng tập với người thật, đặt sau danh sách kịch bản (R3, F76: người mới chơi được ngay) */
  practiceSection?: ReactNode;
  /**
   * Mở phòng tập với kịch bản này. Có thì hiện nút chọn kênh: kênh "Email / Tâm thư" (v3.0 W3) luôn vào đây.
   * W5 (F40): kịch bản tiếng Anh cũng vào đây ở cả hai kênh, vì ván 10 lượt do server giữ chỉ có tiếng Việt.
   */
  onSelectRehearsal?: (scenario: Scenario, channel: RehearsalChannel) => void;
  /** W5 (F40): ngôn ngữ cuộc nhắn của danh sách; không truyền = theo ngôn ngữ giao diện */
  chatLang?: ChatLang;
  /** W5 (F40): có (cùng onSelectRehearsal) thì hiện nút chọn "Ngôn ngữ cuộc nhắn" */
  onChatLangChange?: (lang: ChatLang) => void;
}

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; scenarios: Scenario[] };

export default function ScenarioPicker({
  onSelect,
  playerBadge,
  settingsButton,
  defaultLevel = null,
  resumeCard,
  practiceSection,
  onSelectRehearsal,
  chatLang,
  onChatLangChange,
}: Props) {
  const t = useDictionary();
  const uiLang = useUiLang();
  const lang = chatLang ?? uiLang;
  const text = t.game.picker;
  const levels = t.practice.difficulties;
  const [channel, setChannel] = useState<RehearsalChannel>("chat");
  const [classic, setClassic] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const canPlayClassic = lang === "vi" && channel === "chat";
  const [state, setState] = useState<State>({ kind: "loading" });
  // null = theo nhân vật; chọn Dễ/Vừa/Khó thì ghi đè cho mọi kịch bản
  const [level, setLevel] = useState<Difficulty | null>(defaultLevel);
  const [shownDefault, setShownDefault] = useState(defaultLevel);
  if (defaultLevel !== shownDefault) {
    // vừa đổi trong cài đặt thì hàng nút đổi theo
    setShownDefault(defaultLevel);
    setLevel(defaultLevel);
  }
  const optionsId = useId();
  // Đang gập vẫn phải thấy ván sắp mở kiểu gì
  const summary = [
    level ? levels[level] : t.common.difficultyAuto,
    ...(onSelectRehearsal
      ? [
          ...(lang !== uiLang ? [t.practice.dossierLangs[lang]] : []),
          channel === "email" ? text.email : t.practice.channels.chat.label,
          ...(canPlayClassic && classic ? [text.classic] : []),
        ]
      : []),
  ].join(" · ");
  const effective = (sc: Scenario): Difficulty =>
    level ?? sc.difficulty ?? "medium";

  // Mỗi lần bấm "Thử lại" hay đổi ngôn ngữ cuộc nhắn là một lượt tải mới. Trạng thái "đang tải" đặt ngay
  // trong lúc vẽ (như độ khó ở trên), để danh sách ngôn ngữ cũ không còn bấm được; effect chỉ gọi server
  // và ghi kết quả khi server trả lời (không setState đồng bộ trong effect).
  const [loadedLang, setLoadedLang] = useState(lang);
  if (lang !== loadedLang) {
    setLoadedLang(lang);
    setState({ kind: "loading" });
  }
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let isStale = false;
    getScenarios(lang)
      .then((scenarios) => {
        if (!isStale) setState({ kind: "ready", scenarios });
      })
      .catch((e: unknown) => {
        if (!isStale)
          setState({
            kind: "error",
            message: e instanceof Error ? e.message : String(e),
          });
      });
    return () => {
      isStale = true;
    };
  }, [attempt, lang]);

  function retry() {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-5 px-4 py-4">
      {(playerBadge || settingsButton) && (
        <div className="-mb-2 flex items-center gap-2 self-end">
          {playerBadge}
          {settingsButton}
        </div>
      )}
      <header className="flex flex-col items-center gap-1 text-center">
        {/* tên game giữ nguyên ở mọi ngôn ngữ (F67) */}
        <h1 lang="vi" className="text-3xl font-extrabold tracking-tight text-primary">
          Dỗ Dành Simulator
        </h1>
        <p className="text-base font-semibold text-ink-muted">
          {t.common.tagline}
        </p>
      </header>

      {resumeCard}

      <section aria-labelledby="pick-title" className="flex flex-col gap-3">
        <h2 id="pick-title" className="text-base font-bold text-ink-muted">
          {text.title}
        </h2>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-expanded={isOptionsOpen}
            aria-controls={optionsId}
            onClick={() => setIsOptionsOpen((open) => !open)}
            className="flex min-h-11 items-center gap-2 rounded-input bg-surface-high px-3 text-left text-sm font-semibold text-ink-muted transition-colors hover:bg-primary-soft hover:text-primary"
          >
            <span className="shrink-0 text-ink">{text.options}</span>{" "}
            <span className="min-w-0 flex-1 truncate">{summary}</span>
            <span aria-hidden="true" className={`shrink-0 transition-transform ${isOptionsOpen ? "rotate-180" : ""}`}>▾</span>
          </button>
          {isOptionsOpen && (
            <div id={optionsId} className="flex flex-col gap-2">
              <div
                role="radiogroup"
                aria-label={text.difficulty}
                className="grid grid-cols-[auto_1fr_1fr_1fr] gap-1"
              >
                {([null, "easy", "medium", "hard"] as const).map((d) => (
                  <button
                    key={d ?? "auto"}
                    type="button"
                    role="radio"
                    aria-checked={level === d}
                    onClick={() => setLevel(d)}
                    className={`min-h-11 rounded-chip px-2 text-sm font-semibold transition-colors ${
                      level === d
                        ? "bg-primary text-on-primary shadow-press"
                        : "bg-surface-high text-ink-muted hover:bg-primary-soft hover:text-primary"
                    }`}
                  >
                    {d ? levels[d] : t.common.difficultyAuto}
                  </button>
                ))}
              </div>

              {onSelectRehearsal && (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-[1.1fr_1fr]">
                    {onChatLangChange && (
                      <ChoiceGroup
                        compact
                        label={text.chatLang}
                        hint={text.chatLangHints[lang]}
                        value={lang}
                        options={(["vi", "en"] as const).map((l) => ({ value: l, label: t.practice.dossierLangs[l] }))}
                        onChange={(l) => { setClassic(false); onChatLangChange(l); }}
                      />
                    )}
                    <ChoiceGroup
                      compact
                      label={t.practiceUi.entry.channel}
                      value={channel}
                      options={(["chat", "email"] as const).map((c) => ({ value: c, label: c === "email" ? text.email : t.practice.channels.chat.label }))}
                      onChange={(c) => { setClassic(false); setChannel(c); }}
                    />
                  </div>
                  {canPlayClassic && (
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 self-start px-1 text-sm font-semibold text-ink-muted">
                      <input type="checkbox" checked={classic} onChange={(e) => setClassic(e.target.checked)} className="size-5 accent-primary" />
                      {text.classic}
                    </label>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {state.kind === "loading" && (
          <div
            role="status"
            aria-label={text.loading}
            className="flex flex-col gap-4"
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-28 rounded-card bg-surface-high motion-safe:animate-pulse"
              />
            ))}
          </div>
        )}

        {state.kind === "error" && (
          <div className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center shadow-card">
            <p role="alert" className="text-base text-danger">
              😵 {state.message}
            </p>
            <button
              type="button"
              onClick={retry}
              className={PRIMARY_BUTTON}
            >
              {t.common.retry}
            </button>
          </div>
        )}

        {state.kind === "ready" && state.scenarios.length === 0 && (
          <p className="rounded-card bg-card p-6 text-center text-ink-muted shadow-card">
            {text.empty}
          </p>
        )}

        {state.kind === "ready" && state.scenarios.length > 0 && (
          <ul className="flex flex-col gap-4">
            {state.scenarios.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    const picked = { ...s, difficulty: effective(s) };
                    if (onSelectRehearsal && !(canPlayClassic && classic)) onSelectRehearsal(picked, channel);
                    else onSelect(picked);
                  }}
                  className="flex w-full items-start gap-4 rounded-card bg-card p-4 text-left shadow-press ring-primary transition hover:ring-2 focus-visible:outline-2 focus-visible:outline-primary active:translate-y-1 active:shadow-none"
                >
                  <span aria-hidden="true" className="relative shrink-0">
                    <span className="grid size-14 place-items-center rounded-input bg-primary-soft text-3xl">
                      {s.emoji}
                    </span>
                    <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-chip bg-primary text-sm font-bold text-on-primary ring-2 ring-card">
                      1
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    {/* F67: tên và câu mở đầu là dữ liệu theo ngôn ngữ cuộc nhắn, không theo ngôn ngữ giao diện */}
                    <span lang={s.chatLang ?? "vi"} className="text-base font-semibold break-words text-ink">
                      {s.title}
                    </span>
                    {/* issue #3: câu mở đầu là "tin nhắn chưa đọc", gây tò mò hơn bối cảnh (bối cảnh nằm ở đầu màn chat) */}
                    <span lang={s.chatLang ?? "vi"} className="line-clamp-2 text-sm font-semibold text-ink">
                      <span className="text-primary">{s.partnerName}:</span>{" "}
                      {s.opening}
                    </span>
                    <span
                      className={`mt-1 self-start rounded-chip px-3 py-0.5 text-sm font-semibold ${DIFFICULTY_CHIP[effective(s)]}`}
                    >
                      {levels[effective(s)]}
                    </span>
                    <span className="sr-only">{text.unread}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {practiceSection}
    </div>
  );
}

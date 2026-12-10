# TASKS: lộ trình 120 phút

**A = Design & Frontend** (Stitch, React). **B = AI & Backend & Test** (prompt, API, luật game, e2e).
Hai người làm song song, chỉ gặp nhau ở `shared/contract.ts` (đã chốt sẵn).
Mỗi task: tạo nhánh → **dán prompt vào Claude Code** → `npm run check` xanh → push → PR → người kia xem 1 lượt → squash merge → `git switch main && git pull`.

> Đánh dấu `[x]` khi task đã merge. Bị kẹt quá 10 phút thì cắt phần "Should" của task đó, không cắt test.

## T+0 → T+10 · Setup (cả 2)
- [ ] Clone repo, chạy `npm ci`, `npx playwright install chromium`. Copy `.env.example` thành `.env`, điền `GEMINI_API_KEY`.
- [ ] `npm run dev` → mở http://localhost:5173 thấy tiêu đề. `npm run check` và `npm run e2e` đều xanh.
- [ ] Cài skills: `npx skills add google-labs-code/stitch-skills --skill '*' -a claude-code` (chỉ A bắt buộc).
- [ ] A: lấy Stitch API key (stitch.withgoogle.com → Settings → API Keys), đặt biến môi trường `STITCH_API_KEY`, mở lại Claude Code, chạy `/mcp` kiểm tra thấy `stitch`, `playwright`, `context7`.
- [ ] Cả 2 đọc `PRD.md` §4–5 và `docs/api-contract.md` (5 phút).

---

## Người A: Design & Frontend

### A1 · Design system bằng Stitch · `design/A1-stitch` · T+10 → T+35
Prompt:
```
Đọc CLAUDE.md, docs/design-rules.md, docs/screens/*.md và docs/flows/game-loop.md.
Dùng Stitch MCP: tạo project "Do Danh Simulator", sinh 4 màn mobile 390px (chọn kịch bản, chat đang chơi,
thắng, thua) theo phong cách "chat app vui, drama, có cảm giác game" và đúng design-rules.
Sau đó dùng skill design-md (hoặc stitch::extract-design-md) để xuất .stitch/DESIGN.md
(màu theo 5 emotion, surface, text, radius, shadow, font Be Vietnam Pro, thang cỡ chữ).
Chuyển token vào @theme trong src/index.css và thêm font Be Vietnam Pro vào index.html.
Lưu ảnh chụp 4 màn vào docs/screens/img/. Chạy npm run check rồi commit.
```
**Xong khi:** `.stitch/DESIGN.md` tồn tại, `src/index.css` có token, có 4 ảnh màn hình.
→ Sau đó (2 phút): bổ sung vào `docs/design-rules.md` các tiêu chí design rút ra từ slide môn học.

### A2 · API client + màn chọn kịch bản · `feat/A2-scenario-picker` · T+35 → T+50
```
Dùng skill do-danh-ui. Tạo src/lib/api.ts (getScenarios, postTurn, postHint; dùng type trong
shared/contract.ts; ném Error có message tiếng Việt khi res không ok) và src/lib/emotion.ts.
Tạo ScenarioPicker.tsx theo docs/screens/scenario-picker.md, có 3 trạng thái loading/lỗi/có dữ liệu.
Viết test trước (mock api bằng vi.mock): hiển thị 3 thẻ, bấm thẻ gọi onSelect(scenario), lỗi thì có nút Thử lại.
App.tsx giữ state màn hiện tại: 'pick' | 'chat' | 'result' (useState, không thêm router).
```

### A3 · Màn chat + thanh điểm · `feat/A3-chat` · T+50 → T+80 (task lớn nhất)
```
Dùng skill do-danh-ui. Theo docs/screens/chat.md và PRD US2: tạo ForgivenessBar.tsx (role=progressbar,
đổi màu theo điểm, hiện delta bay lên), ChatBubble.tsx, ChatScreen.tsx.
ChatScreen giữ history/score/turnsUsed và gọi postTurn; điểm và trạng thái LẤY TỪ RESPONSE, không tự tính.
Khoá nút khi đang chờ, bubble "đang gõ…", lỗi thì toast và không trừ lượt, validate 1..500 ký tự, Enter để gửi.
Khi status != 'playing' thì gọi onFinish(result).
Test: gửi tin → thấy reply và điểm mới; API lỗi → lượt giữ nguyên; tin rỗng → nút Gửi bị khoá.
```
Nếu B2 chưa merge thì vẫn làm được nhờ mock `postTurn` trong test. Chạy thật sau khi B2 merge.

### A4 · Màn kết quả + Quân sư UI · `feat/A4-result-hint` · T+80 → T+95
```
Dùng skill do-danh-ui. ResultScreen.tsx theo docs/screens/result.md (thắng có confetti nhẹ bằng CSS,
motion-safe; thua nền tối) và các nút Chơi lại / Chọn kịch bản khác / Copy kết quả (navigator.clipboard).
HintPanel.tsx: nút "💡 Hỏi Quân sư" gọi postHint, hiện suggestion + why, nút "Dùng câu này" điền vào
ô nhập (không tự gửi, không tính lượt). Viết test cho cả 2.
```

---

## Người B: AI, Backend, Test

### B1 · Luật game (TDD) · `feat/B1-game-logic` · T+10 → T+25
```
Đọc CLAUDE.md và PRD.md §5. Dùng TDD: viết shared/game.test.ts TRƯỚC, sau đó mới viết shared/game.ts gồm các hàm thuần:
- clampDelta(d): làm tròn và kẹp về -30..30, NaN thì trả 0
- applyTurn(score, delta) → score mới kẹp 0..100
- getStatus(score, turnsUsed) → 'won' | 'lost' | 'playing' (dùng hằng số GAME)
- parseAiTurn(raw: string) → AiTurn | null (JSON hỏng, reply rỗng → null; emotion lạ → 'angry'; delta qua clampDelta)
Test đủ biên: 99+1, 5-30, đúng lượt thứ 10, chuỗi JSON nằm trong ```json fence, reply chỉ có khoảng trắng.
```

### B2 · Prompt + POST /api/turn · `feat/B2-turn-api` · T+25 → T+50
```
Tạo server/prompt.ts: buildTurnSystemPrompt(scenario, score, turnsLeft) bằng tiếng Việt: nhập vai
scenario.persona, trả lời ≤ 2 câu, giọng tự nhiên kiểu tin nhắn; quy tắc chấm delta (xin lỗi chung chung
+0..5; nhận lỗi cụ thể và có hành động bù đắp +10..25; đổ lỗi, cãi, "thôi mà" -10..-30; lặp lại câu cũ -5);
cảm xúc phải khớp điểm hiện tại; không bao giờ thoát vai, không nhắc mình là AI.
Thêm TURN_JSON_SCHEMA (reply, delta integer, emotion enum).
Trong server/app.ts thêm POST /api/turn theo docs/api-contract.md: validate input → map history
(partner→model) → llm.generateJson → parseAiTurn → applyTurn/getStatus → trả TurnResponse; lỗi → 502.
Test bằng supertest + một fake Llm trả về chuỗi cố định: happy path, 400 (rỗng / quá 500 ký tự / score sai),
404, 502 khi LLM ném lỗi hoặc trả rác, delta 999 bị kẹp về 30.
```
**Merge sớm nhất có thể**, vì A3 cần route này để chạy thật.

### B3 · Quân sư AI: POST /api/hint · `feat/B3-hint-api` · T+50 → T+65
```
Thêm buildHintSystemPrompt (vai "Quân sư tình cảm" hóm hỉnh, đứng về phía người chơi, gợi ý MỘT câu
người chơi có thể gửi tiếp dựa trên persona + history + score, kèm why ≤ 1 câu) và HINT_JSON_SCHEMA.
Route POST /api/hint theo contract, validate giống /api/turn. Test supertest với fake Llm (200/400/404/502).
Cập nhật createMockLlm để trả JSON hợp lệ cho cả hint (phân biệt theo jsonSchema hoặc system prompt).
```

### B4 · E2E + cân bằng prompt · `test/B4-e2e` · T+65 → T+95
```
Viết e2e/game.spec.ts (Playwright, LLM_MODE=mock): chọn kịch bản → gửi "xin lỗi" 4 lần → thấy màn thắng;
gửi "thôi mà" liên tục → thua; bấm Quân sư → thấy gợi ý → Dùng câu này → ô nhập được điền.
Sau đó chơi thật với key (npm run dev) mỗi kịch bản 2 ván (dỗ tốt / dỗ tệ) theo skill add-scenario,
chỉnh prompt nếu lệch. Ghi kết quả vào DECISIONS.md (bảng: kịch bản, kiểu dỗ, số lượt, thắng/thua).
```
(Chờ A3 và A4 merge rồi mới viết các bước UI. Trước đó dùng Playwright MCP để khám phá selector.)

---

## T+95 → T+110 · Tích hợp và kiểm thử (cả 2)
- [ ] `main` đã có đủ A1–A4 và B1–B4. CI xanh trên PR cuối.
- [ ] Mỗi người chơi thật 3 ván trên điện thoại (mở `npm run dev -- --host` rồi vào IP LAN). Ghi bug vào issue, sửa ngay bug chặn luồng chơi.
- [ ] Kiểm tra lại: key không có trong bundle (`npm run build` rồi `grep -r AIza dist` phải ra rỗng).

## T+110 → T+120 · Bàn giao
- [ ] README: ảnh chụp 3 màn, GIF demo ngắn, hướng dẫn chạy, ghi rõ ai làm task nào.
- [ ] `git tag v1.0 && git push --tags`. Nộp link repo.

## Nếu dư thời gian (theo thứ tự)
US5 Copy kết quả (nếu chưa làm) → âm thanh "ting" khi +delta → US6 kịch bản tự tạo → deploy (Render hoặc Railway cho API, hoặc gộp Express serve `dist/`).

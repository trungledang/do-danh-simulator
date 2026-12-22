# 💔 Dỗ Dành Simulator

> **Phòng tập trước khi nhắn thật.** Game chat với nhân vật AI đang giận: người yêu, mẹ, giảng viên, nhóm trưởng, cô chủ trọ. Có **Quân sư AI** gợi ý câu dỗ khi bí.

Đồ án nhóm môn **COMP1682 (AI)**: 2 người, làm trong 2 giờ bằng vibe coding với Claude Code, theo mô hình Waterfall.
Lấy cảm hứng từ **哄哄模拟器** (Trung Quốc, 2024: 700.000 người chơi trong 24 giờ). Bản này Việt hoá và đổi cơ chế: điểm được chấm dựa trên **tâm lý học về lời xin lỗi**, mỗi nhân vật có **một mong muốn bí mật** để người chơi khám phá.


<p align="center"><img src="docs/demo.gif" alt="Demo: chọn Khánh, hỏi Quân sư, được tha thứ sau 4 lượt; rồi bị Linh block" width="300"></p>

| Chọn kịch bản | Quân sư gợi ý | Đang dỗ | Được tha thứ | Bị block |
|---|---|---|---|---|
| ![Màn chọn kịch bản: chọn độ khó, câu mở đầu của nhân vật như tin nhắn chưa đọc](docs/screens/img/app-picker.png) | ![Quân sư gợi ý một câu kèm lý do](docs/screens/img/app-hint.png) | ![Màn chat: thanh điểm tha thứ 70, các nhãn vì sao được điểm](docs/screens/img/app-chat.png) | ![Màn thắng: Thánh dỗ, điều Khánh thầm mong, điểm mạnh](docs/screens/img/app-won.png) | ![Màn thua: bị Linh block, hoá ra Linh chỉ mong](docs/screens/img/app-lost.png) |

<sub>Ảnh chụp ván chơi thật với AI (Groq qwen), khổ 390px.</sub>

| Màn chào | Hướng dẫn ván đầu | Hồ sơ | Cài đặt |
|---|---|---|---|
| ![Màn chào: tạo tài khoản, đăng nhập, hoặc chơi với tư cách khách](docs/screens/img/app-welcome.png) | ![Hướng dẫn bước 1 trên 3, chỉ vào thanh điểm](docs/screens/img/app-tutorial.png) | ![Hồ sơ: danh hiệu, số ván, tỉ lệ thắng, chuỗi thắng](docs/screens/img/app-profile.png) | ![Cài đặt: âm thanh, chuyển động, cỡ chữ, độ khó](docs/screens/img/app-settings.png) |

---

## Chơi thế nào
1. Chọn một nhân vật đang giận. Mỗi người có bối cảnh, giọng nhắn tin và tính cách riêng.
2. Điểm tha thứ bắt đầu theo độ khó: **Dễ 40 · Vừa 30 · Khó 25**. Mỗi nhân vật có độ khó riêng, hoặc bạn tự chọn một mức cho mọi kịch bản. Mặc định là phòng tập V3. Bật **Ván cổ điển · 10 lượt** khi chọn Tin nhắn và Tiếng Việt để chơi theo luật cũ. Câu quá đáng thì bị block ngay.
3. Mỗi lượt, nhân vật trả lời đúng giọng của mình, và bạn thấy **vì sao** mình được hay mất điểm:
   `✓ Nhận lỗi cụ thể · ✓ Bù đắp cụ thể · ✗ Viện cớ, đổ lỗi`
4. Bí thì bấm **💡 Hỏi Quân sư** để nhận gợi ý một câu và lý do câu đó hiệu quả.
5. Lên **100** là được tha thứ 🎉. Về **0** hoặc hết lượt thì bị block 🚫.

**Khách hay tài khoản?** Khách chơi được ngay và không lưu gì trên server. Có tài khoản (email hoặc Google) thì có thống kê, 6 huy hiệu, chơi tiếp ván dở ở máy khác, và cài đặt đi theo tài khoản.

| Nhân vật | Tình huống |
|---|---|
| 🙂 Linh | Quên kỷ niệm 1 năm, đi đá bóng tới 10h tối |
| 🩴 Mẹ | Thấy bảng điểm môn AI 3.5/10 lúc đang ngồi nhà hàng xóm |
| 📋 Thầy Minh | Nộp đồ án trễ 3 ngày, file `DoAn_Final_Fix2.zip` lúc 2h sáng |
| 💀 Khánh | Nhóm trưởng phát hiện slide của bạn còn nguyên câu "Dưới đây là phần trình bày..." |
| 🔑 Cô Phượng | Chủ trọ: trễ tiền phòng, ăn lẩu nhảy cầu dao, giấu mèo trong tủ |

---

## Cách hoạt động

```
 Trình duyệt (React + Vite + Tailwind)
   │  người chơi gõ tin nhắn
   ▼
 POST /api/turn  (Express)
   │  1. validate: tin 1..500 ký tự, điểm 0..100, đếm lượt từ history (không tin FE)
   │  2. ghép system prompt: hồ sơ nhân vật + bối cảnh + điểm hiện tại
   ▼
 Chuỗi LLM dự phòng  ── Gemini 3.1 Flash Lite → Gemini 3 Flash Preview → qwen3.8-27b (Groq) → gpt-oss-120b → gpt-oss-20b
   │  model nào lỗi hoặc hết quota thì tự chuyển model sau
   │  output là JSON theo schema: { signals: {...10 tín hiệu...}, reply: "..." }
   ▼
 shared/game.ts  (hàm thuần, có test)
   │  computeDelta(signals, điểm)  → điểm cộng/trừ
   │  emotionFromScore(điểm mới)   → furious / angry / sulky / softening / happy
   │  getStatus(...)               → playing / won / lost
   │  buildReasons(signals)        → ["✓ Nhận lỗi cụ thể", ...]
   ▼
 { reply, delta, score, emotion, status, reasons }  → UI vẽ thanh điểm + chip lý do
```

### Ý tưởng chính: AI nhận diện, code tính điểm
Bản gốc 2024 để AI **tự nghĩ ra một con số** cho mỗi lượt. Điểm vì thế thất thường, không giải thích được và không test được.
Ở đây AI chỉ làm việc nó giỏi: **đọc tin nhắn và đánh dấu 10 tín hiệu**. Mọi con số do code tính, theo cùng một công thức cho mọi lượt.

| Tín hiệu AI đánh dấu | Điểm | Cơ sở |
|---|---|---|
| Nhận trách nhiệm (không / chung chung / cụ thể) | 0 / +3 / **+8** | Lewicki, Polin & Lount (2016): thành phần quan trọng nhất của lời xin lỗi |
| Đề nghị bù đắp (không / hứa suông / cụ thể, có thời điểm) | 0 / +3 / **+8** | Lewicki et al. (2016): quan trọng thứ hai |
| Thấu cảm | 0 / +2 / +6 | |
| Xưng hô (hỗn / bình thường / lễ phép) | −6 / 0 / +2 | Văn hoá Việt: vai vế, "dạ, ạ", giữ thể diện |
| Viện cớ · Coi nhẹ ("thôi mà") · Khinh miệt | −8 · −10 · **−15** | Gottman: "Four Horsemen", những thứ phá hỏng hoà giải |
| Lặp ý cũ · Chạm điều nhân vật ghét | −5 · −8 | |
| 💡 Chạm **điều thầm mong** (chỉ lần đầu) | **+12** | Cơ chế khám phá, mới so với bản 2024 |

- **Đang càng giận thì lời dỗ càng khó lọt tai** (hiện tượng *flooding*): phần điểm cộng nhân với 0.6 khi điểm < 30, 0.8 khi < 70, 1.0 khi ≥ 70.
- Lời dỗ hoàn hảo vẫn cần **ít nhất 4 lượt** mới thắng. Điều này có test giữ, nên game không bao giờ quá dễ.

### Nhân vật và điều thầm mong
Hồ sơ mỗi nhân vật gồm cách nhắn tin (xưng hô đổi theo cơn giận, emoji, thói quen kiểu Zalo), câu mẫu cho 4 mức giận, điều làm nguôi, điều làm giận thêm và **một điều thầm mong**. Ví dụ: mẹ mắng vì lo con học xa nhà sống khép kín, và thầm mong con hứa **cuối tuần về ăn cơm**.
- Điều thầm mong **chỉ nằm ở server** (`server/personas.ts`). Nó không có trong `/api/scenarios` và **không có trong prompt của Quân sư**: khi chơi thử, Quân sư từng làm lộ đáp án dù prompt đã cấm, nên nhóm bỏ hẳn bí mật khỏi prompt của nó. Cả hai điều đều có test giữ.
- Giọng văn được viết cùng **Antigravity (agy)**, sau đó review lại về độ tự nhiên và văn hoá.

### Quân sư AI: chatbot hỗ trợ người dùng
`POST /api/hint` gửi toàn bộ hội thoại cho một vai AI khác, **đứng về phía người chơi**. Vai này trả về **một câu gợi ý** và **một câu giải thích**. Gợi ý chỉ được điền vào ô nhập, không tự gửi và không tính là một lượt.

### Vì sao chọn chuỗi model này
Nhóm đo bằng chính prompt của game (chi tiết trong [`DECISIONS.md`](DECISIONS.md)):

| Model | Tốc độ/lượt | Nhận xét |
|---|---|---|
| **qwen/qwen3.8-27b** (Groq) | ~0.7–1.8 giây | Tiếng Việt tự nhiên nhất, chấm tín hiệu đúng |
| gemini-3.1-flash-lite | trung vị 2,04 giây | Gemini chính, đo 19/12 |
| gemini-3-flash-preview | trung vị 1,73 giây | Dự phòng, 1/3 lần quá 8 giây |
| openai/gpt-oss-120b / 20b | ~0.6–0.7 giây | Nhanh nhưng sai xưng hô, chấm lệch; chỉ để chữa cháy |
| gemini-3.5-flash | ~55 giây | Quá chậm cho chat (do chế độ thinking) |

Gói miễn phí của Groq giới hạn ~8.000 token/phút cho **mỗi** model, trong khi một lượt tốn ~1.900 token. Vì vậy nhóm xếp **chuỗi nhiều model**: mỗi model có quota riêng, model này lỗi thì model sau trả lời.

---

## Chạy thử
```bash
npm ci
cp .env.example .env     # điền GROQ_API_KEY (và GEMINI_API_KEY nếu có); bỏ trống cả hai = dùng mock
npm run dev              # web http://localhost:5173 · api http://localhost:3001
```

### Bật thêm (không bắt buộc)
Điền vào `.env`, cách lấy nằm trong `.env.example`. Bỏ trống thì game vẫn chạy.
- `GOOGLE_CLIENT_ID`: hiện nút đăng nhập Google.
- `SMTP_USER`, `SMTP_PASSWORD`: gửi mã xác nhận qua email thật. Bỏ trống khi dev thì mã in ra terminal.

### Trước khi đưa lên mạng
- Đặt `NODE_ENV=production` và chạy qua HTTPS. Thiếu bước này thì cookie đăng nhập đi qua kết nối không mã hoá, và mã xác nhận bị in ra log.
- Ở production mà thiếu SMTP thì phần tài khoản tự tắt, kể cả nút Google.
- Có proxy đứng trước thì đặt `TRUST_PROXY`, để giới hạn số lần thử theo đúng IP.
- Server web phải trả `index.html` cho mọi địa chỉ không phải `/api`. `npm start` ở production tự phát `dist/` như vậy.
- Dữ liệu người chơi nằm ở `data/app.db`. Mỗi lần nâng cấp cấu trúc, server để lại một bản sao `.bak` cạnh đó: bản sao vẫn còn tài khoản đã xoá sau này, nên xoá nó khi bản mới đã chạy ổn.

### Bản dùng thử công khai
Một server phát cả giao diện và `/api`, chỉ chơi khách, có ngân sách AI chung cho cả trang và lời báo riêng tư trước khi dùng (F79). Cấu hình cho Render gói Free ở `render.yaml`, từng bước ở [docs/deploy.md](docs/deploy.md).

## V3: Phòng tập trước khi nhắn thật

Từ V3, ngoài game 10 lượt còn có **phòng tập** để thử trước khi nhắn người thật:
- **Người quen (hồ sơ):** tạo nhân vật từ một dòng mô tả hoặc ảnh chụp đoạn chat (làm mờ trên trình duyệt, đổi vai nếu nhận nhầm).
- **Rẽ nhánh:** "Thử câu khác" ở bất kỳ tin nào, so sánh hai nhánh điểm và lý do.
- **Thư (email):** chấm riêng cho thư, soi từng câu đỏ/vàng/xanh. **Kiểm tra trước khi gửi:** dán bản nháp, xem tác động và 2 bản sửa giữ giọng mình.
- **Phòng phân tích tâm lý:** phân tích từng câu sau trận (Lewicki, Gottman, Voss, IRP, NVC, thể diện Việt), thẻ chiêu 30 giây, sổ tay.
- **Sáng/tối, kiểu chat Zalo, giao diện VI/EN**, lịch sử tập trên máy tự xoá theo giờ, nút **Xoá khẩn cấp**, chế độ không lưu (0 dòng trong DB).

Kết quả kiểm thử và chỗ còn cần AI thật: [docs/scorecard.md](docs/scorecard.md), 25 ca đối kháng: [docs/adversarial.md](docs/adversarial.md).

---

## Test
```bash
npm run check   # lint + typecheck + unit/API test (không cần API key)
npm run e2e     # Playwright trên trình duyệt thật, dùng mock LLM
npm run adversarial  # 25 ca đối kháng của V3, in X/25
npm run eval:live    # 5 ca cần AI thật, tự đọc .env, chạy được trên key free (GEMINI_API_KEY hoặc GROQ_API_KEY); xem trước: npm run eval:live -- --dry-run
```
- **~1.500 test** unit, API và component (Vitest + Supertest), **61 test e2e** (gồm 56 ảnh chụp 390×844 và 1280×800, sáng/tối, VI/EN). Phần AI được thay bằng mock nên test tất định, không tốn quota, và CI không cần secret.
- Luật điểm được test kỹ ở các biên: 99+1, sàn 0, lượt thứ 10, JSON hỏng, AI cố ghi `delta: 999`, bí mật không lộ ra API.
- GitHub Actions chạy lint, typecheck, test và e2e trên mỗi PR. `main` đã được bảo vệ: phải qua PR và CI xanh mới merge được.

---

## Cách nhóm làm việc với AI
| Yêu cầu môn học | Trong repo |
|---|---|
| CLAUDE.md ghi luật và phương pháp | [`CLAUDE.md`](CLAUDE.md): Waterfall 5 stage có điều kiện chuyển stage, luật code, quy ước Git |
| Skills | `.claude/skills/do-danh-ui` (từ Stitch đến component có test), `.claude/skills/add-scenario` (thêm và cân bằng nhân vật); `.claude/skills/do-danh-account` (luật bảo mật tài khoản); cùng `stitch::generate-design` và `frontend-design` |
| MCP | [`.mcp.json`](.mcp.json): Stitch (thiết kế), Playwright (kiểm tra UI), Context7 (tra docs) |
| Design system theo Stitch | `docs/design-rules.md` + `docs/screens/*.md` → Stitch → `.stitch/DESIGN.md` → token Tailwind |
| Chia việc, nhánh riêng | Issue #1–#8, mỗi task một nhánh và một PR; từ v2 mỗi tính năng một commit, merge bằng merge commit |
| Test tự động | Vitest, Supertest, Playwright, CI |
| Chatbot AI hỗ trợ người dùng | Quân sư AI (`/api/hint`) |

**Tài liệu theo Waterfall:** [`PRD.md`](PRD.md) (yêu cầu) → `docs/flows`, `docs/screens`, [`docs/api-contract.md`](docs/api-contract.md) (thiết kế) → [`TASKS.md`](TASKS.md) (lộ trình 120 phút) → [`DECISIONS.md`](DECISIONS.md) (quyết định kèm số đo) → [`common_errors.md`](common_errors.md) (lỗi đã gặp và cách sửa).

## Cấu trúc
```
shared/   contract.ts (hợp đồng FE↔BE) · game.ts (luật điểm) · stats.ts (thống kê, huy hiệu) · scenarios.ts (phần công khai)
server/   account/ (đăng ký, đăng nhập, phiên, hồ sơ) · game/ (ván chơi) · store.ts (SQLite) · app.ts (routes) · prompt.ts · personas.ts (hồ sơ + bí mật) · llm.ts (Groq/Gemini/mock + chuỗi dự phòng) · validate.ts
src/      React UI: components/ (auth, profile, settings) · lib/ (gọi API, địa chỉ trang, cài đặt, âm thanh)
e2e/      Playwright
docs/     flows, screens, design rules, API contract
```

## Thành viên
| Người | Vai trò | Phần việc |
|---|---|---|
| **trungledang** | AI, Backend & Test | Luật điểm theo tâm lý học, prompt và nhân vật, `/api/turn`, `/api/hint`, chuỗi LLM, CI, e2e |
| **decade-bot** | Design & Frontend | Design system Stitch, màn chọn kịch bản, màn chat, màn kết quả, UI Quân sư |

## Lưu ý
Đây là game giải trí, không phải lời khuyên tâm lý. Nhân vật và tình huống đều là hư cấu.

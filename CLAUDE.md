# Dỗ Dành Simulator: luật dự án

Game web: người chơi có 10 lượt chat để dỗ một nhân vật AI đang giận, kèm **Quân sư AI** gợi ý câu nói. Đây là đồ án nhóm 2 người, làm trong 2 giờ theo **Waterfall**.
Đọc theo thứ tự: `PRD.md` → `docs/api-contract.md` → `TASKS.md` (task của bạn) → `common_errors.md`.

## Stack
React 19 + Vite 8 + Tailwind 4 (`src/`) · Express 5 + Groq (qwen, gpt-oss) và Gemini qua chuỗi dự phòng `createFallbackLlm` (`server/`) · types và luật dùng chung (`shared/`) · Vitest + Testing Library + Supertest · Playwright e2e · GitHub Actions CI. Node ≥ 22.13 (dùng `node:sqlite`).

## Lệnh
- `npm run dev`: chạy web :5173 và api :3001. Chưa có `GROQ_API_KEY` lẫn `GEMINI_API_KEY` thì tự dùng mock LLM.
- `npm run check`: lint, typecheck, unit test. **Phải xanh trước mỗi commit.**
- `npm run e2e`: Playwright, luôn chạy với `LLM_MODE=mock`.

## Waterfall: các stage và cổng chuyển stage
1. **Requirements:** `PRD.md` (đã xong). Đổi phạm vi thì ghi vào `DECISIONS.md`.
2. **Design:** `docs/flows/*.md` (Mermaid), `docs/screens/*.md`, `docs/design-rules.md` → Google Stitch → `.stitch/DESIGN.md` → token đưa vào `src/index.css`. Chưa có DESIGN.md thì **không** code UI.
3. **Implementation:** làm từng task trong `TASKS.md`. Mỗi task đi theo chu trình: viết test trước (TDD) → code → `npm run check` xanh → commit → PR.
4. **Testing:** unit (`*.test.ts[x]` đặt cạnh code), API (supertest), e2e (`e2e/`). CI phải xanh mới được merge.
5. **Delivery:** README có ảnh chụp màn hình, tag `v1.0`.

## Luật code
- **Hợp đồng:** `shared/contract.ts` là nguồn sự thật duy nhất cho dữ liệu FE↔BE. Sửa nó phải sửa kèm `docs/api-contract.md` trong cùng PR, và báo người còn lại.
- **Luật game** chỉ nằm trong `shared/game.ts`, gồm các hàm thuần. UI và server chỉ gọi lại, không tự tính điểm.
- **LLM** chỉ đi qua interface `Llm` (`server/llm.ts`). Route nhận `Llm` qua `createApp({ llm })` để test có thể tiêm mock. Không gọi AI ở frontend, không để key trong code. Đổi hay thêm model thì sửa chuỗi trong `createLlmFromEnv` và ghi số đo vào `DECISIONS.md`.
- Output của AI là dữ liệu chưa tin cậy: parse rồi validate, kẹp `delta`, nếu hỏng thì trả 502. Không bao giờ để crash.
- Test **không** gọi Gemini thật. Test prompt bằng tay qua `npm run dev` với key thật.
- UI theo skill `frontend-design` và `docs/design-rules.md`, trong khuôn `.stitch/DESIGN.md`: mỗi màn một điểm nhấn, chữ trên nút nói đúng việc sẽ xảy ra, lỗi nói rõ cách sửa.
- UI: chỉ dùng token trong `@theme` (`src/index.css`), không hard-code mã màu. Mỗi component một file trong `src/components/`, kèm `*.test.tsx`. Văn bản hiển thị bằng tiếng Việt.
- Giữ nhỏ: không thêm thư viện state hay router. Màn nằm trong `useState` của `App.tsx`, địa chỉ trang do `src/lib/routes.ts` lo: thêm màn mới thì thêm địa chỉ ở đó. Muốn thêm dependency thì ghi lý do vào `DECISIONS.md`.

## Quy ước đặt tên
- **Thư mục:** chữ thường, gom theo chức năng: `server/account/`, `src/components/auth/`. Code dùng chung FE và BE để ở `shared/`.
- **Component React:** `PascalCase.tsx`, trùng tên component, test đặt cạnh: `AuthScreen.tsx`, `AuthScreen.test.tsx`. Màn hình đầy đủ kết thúc bằng `Screen`.
- **File `.ts` khác:** `camelCase.ts`, là danh từ nói rõ nội dung: `rateLimiter.ts`, `mailer.ts`. Tài liệu `.md` và ảnh: `kebab-case`.
- **Biến, hàm:** tiếng Anh, `camelCase`. Hàm bắt đầu bằng động từ (`createSession`, `parseLogin`), boolean là `is/has/can…`, handler là `handleX`, prop sự kiện là `onX`.
- **Type, interface:** `PascalCase`, không thêm tiền tố `I`. **Hằng số cấu hình:** `UPPER_SNAKE_CASE`. Thời gian ghi rõ đơn vị: `CODE_TTL_MS`, `resendAfterSeconds`.
- **DB:** bảng số nhiều, cột `snake_case`. **API:** danh từ số nhiều, chữ thường: `/api/games`.
- Chữ hiển thị, comment và tên test viết tiếng Việt; tên trong code viết tiếng Anh.

## Git
- Không commit thẳng `main`. Mỗi task một nhánh: `feat/<task-id>-<tên>`, ví dụ `feat/B1-game-logic`, `design/A1-stitch`, `test/B4-e2e`.
- Commit theo Conventional Commits, ví dụ `feat(chat): thanh điểm tha thứ`. Commit nhỏ, mỗi commit đều xanh.
- **Làm xong phần nào commit ngay phần đó, kèm ghi chú đầy đủ.** Thân commit nêu: vì sao làm, thay đổi gì (kèm mã chức năng F.. và task V..), đã kiểm tra thế nào, revert thì ảnh hưởng gì. Không để việc đã xong nằm ngoài commit.
- Đổi chức năng, hợp đồng hay quyết định thì cập nhật ghi chú **trong cùng PR**: Bảng chức năng ở `TASKS.md`, `DECISIONS.md`, `docs/api-contract.md`, `common_errors.md`.
- Trước khi commit và trước khi merge: đọc comment mới trên issue và PR, xem lại `git diff --staged`, làm theo mục "Quy trình commit và revert" trong `TASKS.md`. Luôn phải có đường revert.
- **Xong tính năng nào cập nhật `TASKS.md` ngay trong commit của tính năng đó:** đánh dấu việc đã xong, đổi tình trạng ở Bảng chức năng, thêm dòng mới nếu là tính năng chưa có mã F. Không để dồn tới cuối task.
- **Mỗi tính năng một commit riêng**, không gộp cả task vào một commit. Merge PR bằng merge commit (`gh pr merge --merge`), **không squash**, để lịch sử giữ từng tính năng và gỡ riêng được.
- PR nhỏ, merge sớm. Người còn lại xem nhanh 1 lượt. Xung đột ở `shared/` thì hai người cùng giải quyết.

## Skills và MCP của dự án
- Skill `do-danh-ui`: quy ước UI và cách lấy design từ Stitch. Đọc trước khi làm bất kỳ component nào.
- Skill `add-scenario`: thêm kịch bản mới kèm test.
- Skill `do-danh-account`: luật bảo mật và cách test cho tài khoản, email, phiên, dữ liệu người chơi. Đọc trước khi sửa phần này.
- MCP (`.mcp.json`): `stitch` (thiết kế màn hình, cần biến `STITCH_API_KEY`), `playwright` (tự mở trình duyệt kiểm tra UI), `context7` (tra docs mới của React, Vite, Tailwind, Express, @google/genai).
- Skill ngoài: chỉ cần `stitch::generate-design` (tạo, sửa màn trên Stitch; cài bằng `npx skills add google-labs-code/stitch-skills --skill 'stitch::generate-design' -a claude-code`) và `frontend-design`. Không cài cả bộ Stitch: phần còn lại trùng với `do-danh-ui` hoặc dành cho stack khác.

## Khi gặp lỗi
Sửa xong thì thêm một mục vào `common_errors.md` gồm: triệu chứng → nguyên nhân → cách sửa. Đọc file này ở đầu mỗi phiên.

# Common errors

Ghi lỗi đã gặp + cách sửa. Đọc file này đầu mỗi phiên.

## Gemini `gemini-flash-latest` trả 404 / `gemini-3.5-flash` chậm ~55s
- Nguyên nhân: alias không có với key AI Studio này; 3.5-flash bật thinking mặc định.
- Cách sửa: dùng `gemini-3.5-flash-lite` (mặc định trong `server/llm.ts`), fallback `gemini-2.5-flash-lite` khi 503/429.

## Model dự phòng `gemini-2.5-flash-lite` trả 400 "Developer instruction is not enabled for api version v1"
- Nguyên nhân: `@google/genai` 3.9 mặc định gọi API `v1`, nơi `systemInstruction` không dùng được với model này.
- Cách sửa: `new GoogleGenAI({ apiKey, apiVersion: 'v1beta' })` trong `server/llm.ts`.

## 429 "You exceeded your current quota" sau vài lượt test
- Nguyên nhân: key miễn phí bị giới hạn theo phút/ngày; dùng chung 1 key cho dev + test là hết nhanh.
- Cách sửa: mỗi người 1 key; dev UI dùng `LLM_MODE=mock`; giữ 1 key riêng cho demo. API trả 502 thân thiện, FE không trừ lượt.

## Groq qwen trả 400 `json_validate_failed` khi bật suy luận
- Nguyên nhân: qwen3.8-27b ở chế độ reasoning mặc định sinh JSON sai schema.
- Cách sửa: `reasoning_effort: 'none'` cho `qwen/*` (gpt-oss thì `'low'`); chuỗi dự phòng lo phần lỗi lẻ tẻ còn lại.

## Groq strict JSON schema bị từ chối
- Nguyên nhân: strict mode cần `additionalProperties: false` ở mọi object và mọi field nằm trong `required`.
- Cách sửa: xem `TURN_JSON_SCHEMA`, `HINT_JSON_SCHEMA` trong `server/prompt.ts`.

## Groq 429 "Rate limit reached ... tokens per minute (TPM): Limit 8000"
- Nguyên nhân: free tier 8k token/phút cho mỗi model; 1 lượt ~1.9k token -> ~4 lượt/phút/model.
- Cách sửa: chuỗi nhiều model (`createLlmFromEnv`), thêm `GEMINI_API_KEY`; test/dev UI dùng `LLM_MODE=mock`.

## `npm run dev` báo lỗi `vite:command-lock`, hoặc e2e chạy nhầm server cũ (Windows)
- Triệu chứng: `npm run dev` lỗi `vite:command-lock`, hoặc `localhost:3001` vẫn trả `[mock]` dù đã bỏ `LLM_MODE`. E2e có thể hỏng khó hiểu vì Playwright `reuseExistingServer` dùng lại server cũ (code cũ, có khi là AI thật).
- Nguyên nhân: tắt `npm run dev` (concurrently + `tsx watch`) bằng cách kill tiến trình cha thì tiến trình con `vite` / `tsx` vẫn sống và giữ cổng 5173 / 3001.
- Cách sửa: `netstat -ano | findstr LISTENING | findstr ":5173 :3001"` rồi `taskkill /F /T /PID <pid>`. PID của Vite cũng có trong `node_modules/.vite/lock/*.json`. E2e nay chạy cổng riêng (5183/3101) và không dùng lại server cũ, nên không còn chạy nhầm. Nếu Playwright báo cổng bận thì tắt tiến trình sót ở 2 cổng đó.

## Chơi thật bằng AI: sau một lượt thì mọi request bị 400 "history có tin nhắn không hợp lệ" (#25)
- Triệu chứng: ván bị kẹt, gửi tin hay hỏi Quân sư đều lỗi. Chỉ xảy ra với AI thật, mock không tái hiện được.
- Nguyên nhân: AI lan man, trả `reply` dài hơn 1000 ký tự. Server nhận reply đó, nhưng lượt sau lại từ chối khi nó nằm trong `history` (`MAX_HISTORY_TEXT = 1000`).
- Cách sửa: `parseJudgeTurn` kẹp reply bằng `clampReply` (cắt theo ranh giới câu, tối đa `MAX_REPLY_LENGTH = 400`). Nguyên tắc: mọi output AI đều phải được kẹp trước khi đưa vào state.

## Làm theo gợi ý Quân sư mà bị block ngay lượt 1 (#30)
- Triệu chứng: Quân sư gợi ý xưng "tao" với Khánh, bộ chấm gắn `contempt` + `respect: -1`, `isInstantBlock` cho điểm về 0.
- Nguyên nhân: Quân sư không biết người chơi nên xưng hô thế nào; bộ chấm coi tự chê mình/xưng suồng sã là khinh miệt; luật block không xét lời xin lỗi.
- Cách sửa: `PersonaProfile.playerAddress` đưa vào cả prompt Quân sư lẫn bộ chấm; định nghĩa `contempt` chỉ là coi thường NGƯỜI KIA; `isInstantBlock` không bao giờ block khi có `responsibility` hoặc `repair`. Kiểm tra bằng AI thật: 5/5 gợi ý của Quân sư gửi đi đều được cộng điểm, không block.
- Tái phát ở v3 (W5 bắt được bằng ca đối kháng 11): `resolveTurn` (`shared/rules.ts`) xoá nhận lỗi/bù đắp về 0 khi có `contempt` (luật mỉa mai, ca 6) rồi mới gọi `isInstantBlock`, nên lá chắn "có nhận lỗi thì không block" mất tác dụng. Sửa: xét block bằng mức nhận lỗi/bù đắp TRƯỚC luật mỉa mai (`isBlockedTurn`). Luật mới nào biến đổi tín hiệu thì kiểm lại các luật đọc tín hiệu sau nó.

## Windows báo EPERM khi xoá hoặc thay file `.db`
- Nguyên nhân: kết nối `DatabaseSync` còn mở giữ khoá file, kể cả khi bước mở DB ném lỗi giữa chừng.
- Cách sửa: luôn `db.close()` trong nhánh lỗi (xem `createSqliteStore`), và test phải đóng store trước khi dọn thư mục.

## Rê chuột lên nút mà không thấy gì, nhìn như nút hỏng
- Nguyên nhân: Tailwind 4 trả con trỏ của `<button>` về mũi tên mặc định; nhiều nút tự viết class mà quên `hover:`.
- Cách sửa: đặt lại `cursor: pointer` trong `@layer base` (`src/index.css`), và lấy kiểu nút từ `src/lib/buttonStyles.ts` thay vì viết lại từng chỗ.

## Vitest: test xanh hết assert mà vẫn đỏ, lỗi trỏ vào dòng mock ném lỗi
- Triệu chứng: `beforeEach(() => vi.mocked(fn).mockImplementation(...))`, test đặt `fn` ném lỗi thì đỏ sau khi mọi `expect` đã qua.
- Nguyên nhân: arrow function một dòng trả về chính mock; Vitest coi hàm do `beforeEach` trả về là hàm dọn dẹp và gọi nó sau mỗi test, nên mock ném lỗi ngoài test.
- Cách sửa: viết `beforeEach(() => { ... })` có ngoặc nhọn, không trả gì.

## Regex `\b` không khớp chữ tiếng Việt có dấu ("vì" không bao giờ được tách)
- Triệu chứng: tạo nhanh "mẹ mình, 50 tuổi, giận vì mình về muộn" ra `defaultReason: null`.
- Nguyên nhân: `\b` trong JavaScript chỉ coi `[A-Za-z0-9_]` là chữ, nên sau "ì" không có ranh giới từ (kể cả với cờ `u`).
- Cách sửa: dùng `(?:^|\s)` và `\s+` quanh từ tiếng Việt thay cho `\b` (`quickDraft` trong `server/contacts/analysis.ts`).

## AI trả JSON hợp lệ nhưng sai dạng vẫn lọt thành kết quả "của AI"
- Triệu chứng: tạo nhanh ở chế độ thử trả hồ sơ toàn giá trị mặc định thay vì tách câu, vì mock trả `{ "bubbles": [...] }` của phiên chơi và hàm chuẩn hoá tự điền giá trị dự phòng cho mọi trường.
- Cách sửa: trước khi chuẩn hoá phải có trường bắt buộc đúng kiểu (tạo nhanh: `name` là chuỗi; nhập ảnh/dán: có ít nhất một tin đọc được). Không có thì coi là AI lỗi, đi đường dự phòng và trả lại lượt.

## Phiên email Tự do: tới thư thứ 9 thì 413 ("Yêu cầu không hợp lệ")
- Triệu chứng: phiên không lưu (khách) ở kênh email, mỗi thư dài vài nghìn ký tự, chơi tới khoảng thư 9 thì lượt nào cũng 400 "Yêu cầu không hợp lệ".
- Nguyên nhân: phiên không lưu gửi lại cả cửa sổ trí nhớ (tới 25 tin). W3 nâng mỗi tin lên 3000 ký tự, nên body vượt giới hạn JSON 50KB chung; `express.json` trả 413 và `handleError` đổi thành 400.
- Cách sửa: `/api/rehearsal/turn` có bộ đọc JSON riêng 300KB (`server/app.ts`). Nâng giới hạn độ dài tin nào thì tính lại body lớn nhất của route gửi lại lịch sử.

## AI giả (mock) trả nhầm dạng cho schema mới
- Triệu chứng: `/api/presend` với `LLM_MODE=mock` nhận `{ suggestion, why }` của Quân sư thay cho kết quả kiểm tra.
- Nguyên nhân: `createMockLlm` chọn câu trả lời bằng cách tìm chữ trong schema (`'suggestion'`), mà schema presend có `"suggestions"`.
- Cách sửa: xét nhánh mới bằng một key riêng có cả dấu nháy (`'"forecast"'`) và đặt TRƯỚC các nhánh cũ; thêm test Quân sư mock vẫn nhận đúng dạng.

## Vitest: `// @vitest-environment` trỏ đường dẫn thì không ăn, môi trường jsdom không nạp được `node:sqlite`
- Triệu chứng: test vừa vẽ giao diện vừa dựng app Express báo "Cannot bundle Node.js built-in node:sqlite" ở môi trường `jsdom`; đổi docblock thành đường dẫn tới file môi trường tự viết thì không ăn.
- Nguyên nhân: môi trường `jsdom` nạp module kiểu trình duyệt (không có built-in của Node). Docblock chỉ nhận tên khớp `[\w-]+`, nên `./adversarial/x.ts` không được đọc là môi trường.
- Cách sửa: môi trường riêng `jsdom-server` (`adversarial/jsdomServerEnvironment.ts`: dùng lại `builtinEnvironments.jsdom.setup` từ `vitest/runtime`, khai `viteEnvironment: 'ssr'`), đăng ký bằng `test.alias` `'vitest-environment-jsdom-server'` trong `vite.config.ts` (dùng `fileURLToPath` cho chạy được trên Windows), rồi docblock `// @vitest-environment jsdom-server` ở dòng đầu.

## Lượt trả 502 dù còn model
HTTP 200 có thể chứa JSON hỏng hoặc không có lời thoại. Đưa điều kiện đọc được vào vòng thử, riêng giám khảo và cảnh báo an toàn không cần lời thoại.

## Vừa hỗn vừa coi nhẹ vẫn được cộng nhận lỗi
AI có thể bỏ sót mỉa mai. Thêm ví dụ vào prompt và xoá điểm nhận lỗi khi hai tín hiệu cùng xuất hiện, giữ cách xét block của #30.

## Gemini 2.5 Flash Lite có trong danh mục nhưng trả 404
Phải thử generateContent bằng prompt thật trước khi đưa vào chuỗi. Dùng abortSignal ở client, đặt httpOptions.timeout 8 giây bị v1beta trả 400 về deadline.

## Ảnh trả 400/401 chỉ ở ca 16
Ca 16 cố ý dùng khóa sai. Với khóa thật, Scout trả 404 và không có trong danh sách. Dùng ca 15 để kiểm tra OCR và vai, chỉ bật Groq Vision khi có GROQ_VISION_MODEL.

## Phòng tập không có Quân sư cho người quen
/api/hint cũ chỉ tìm kịch bản mẫu. Dùng /api/rehearsal/hint kiểm phiên bằng token và trí nhớ hoặc đọc nhánh đã lưu.

## Nút Tối mất chữ khi rê chuột
Hover nền nhạt từng đè nền đã chọn. Đặt cả nền và chữ ở peer-checked:hover, đo tương phản trong Chromium.

## Bấm kịch bản VI rơi về ván cũ
Điều kiện theo ngôn ngữ che phòng tập. Mặc định vào phiên tập, chỉ dùng ván cũ nếu bật ô 10 lượt ở chat VI.

## X-Ray bị khuất khi tự cuộn
Cuộn xuống đáy hội thoại có thể làm mất đầu thư. Khi thư trả lời đến, cuộn theo đầu thư vừa soi và chừa khoảng cách với thanh điểm.

## Lặp lời xin lỗi vẫn tăng điểm
Phạt lặp bằng một số cố định vẫn cho phép cộng lại lời hứa và điều thầm mong. Trong phòng tập, chặn phần thưởng trùng trước khi tính điểm, bao gồm tiêu đề email. Nhắc lại giới hạn lịch sự chỉ tiêu một lượt.

## Groq strict trả key theo chữ cái, câu xin lỗi tốt chỉ được vài điểm
- Triệu chứng: câu nhận lỗi cụ thể vẫn ra `RESPONSIBILITY_PARTIAL`, `evidence` rỗng. Chỉ thấy với AI thật.
- Nguyên nhân: Groq bỏ qua thứ tự `properties` và sinh key theo chữ cái, nên `bubbles` viết trước `signals`.
- Cách sửa: `orderSchema`/`restoreKeys` trong `server/llm.ts`. Schema mới cần thứ tự thì dựa vào lớp này, và kiểm bằng JSON thô của model.

## Phòng tập không kể bối cảnh, người chơi không biết mình đã làm gì sai
- Triệu chứng: vào chat từ màn chọn chỉ thấy câu mắng mở đầu. Mọi test đều xanh, chỉ thấy khi mở app thật.
- Nguyên nhân: bối cảnh chỉ vẽ ở `ChatScreen`. Khi phòng tập thành mặc định, phần này không được mang sang.
- Cách sửa: `RehearsalScreen` lấy bối cảnh bằng `findScenario(scenarioId, chatLang)`. Đổi màn mặc định thì so từng phần hiển thị với màn cũ.

## Log `[llm] gemini-3.1-flash-lite lỗi (quá giờ)`
- Triệu chứng: thỉnh thoảng một lượt chậm hơn hẳn. Đo 2026-12-20: 7 lần quá giờ khi chơi 40 tin.
- Nguyên nhân: Gemini không trả lời trong 8 giây (`abortSignal` ở `server/llm.ts`) nên chuỗi tự thử lại hoặc sang model sau. Người chơi chỉ thấy chậm.
- Cách sửa: không cần sửa nếu lẻ tẻ. Dồn dập thì kiểm tra mạng và hạn mức.

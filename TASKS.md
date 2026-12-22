# TASKS

Mục lục: [Bảng chức năng](#bảng-chức-năng) · [Đề xuất thêm, chờ duyệt](#đề-xuất-thêm-chờ-duyệt) · [Quy trình commit và revert](#quy-trình-commit-và-revert) · [Tác vụ v3.0](#v30-phòng-tập-trước-khi-nhắn-thật) · [Tác vụ v2](#v2-tài-khoản-hồ-sơ-cài-đặt) · [Lộ trình v1](#v1-lộ-trình-120-phút-đã-xong)

## Bảng chức năng
Nơi duy nhất theo dõi tình trạng chức năng. Mỗi PR đổi tình trạng của chức năng nào thì sửa dòng đó **trong cùng PR**.

✅ Đã có · 🔨 Đang làm · 📅 Đã lên lịch · ⏸️ Để sau · 💭 Chờ duyệt

### Đã có (v1.0, 2026-12-10)
| Mã | Chức năng | Tình trạng | Nơi làm |
|---|---|---|---|
| F01 | 5 kịch bản, thẻ kiểu "tin nhắn chưa đọc" | ✅ | #12, #18, #23 |
| F02 | Chat 10 lượt, "Đã xem", "đang gõ…", lỗi không trừ lượt | ✅ | #10, #19 |
| F03 | Thanh điểm tha thứ, 5 cảm xúc, chip lý do cộng/trừ | ✅ | #9, #12, #19, #28 |
| F04 | Độ khó theo nhân vật và người chơi tự chọn | ✅ | #24, #26 |
| F05 | Câu quá đáng bị block ngay | ✅ | #24, #31 |
| F06 | Điều thầm mong, tiết lộ khi hết ván | ✅ | #12, #17 |
| F07 | Quân sư AI gợi ý câu và lý do | ✅ | #11, #20, #22, #31 |
| F08 | Màn thắng/thua, danh hiệu, copy kết quả | ✅ | #20, #22 |
| F09 | Chuỗi model AI dự phòng, chế độ mock | ✅ | #13 |
| F10 | CI, unit test, e2e | ✅ | #21 |

### Đã lên lịch (v2, đã duyệt 2026-12-12)
| Mã | Chức năng | Tình trạng | Task |
|---|---|---|---|
| F11 | Màn chào, chơi với tư cách khách | ✅ | V4 |
| F12 | Đăng ký bằng email, xác nhận bằng mã 6 số | ✅ | V2, V4 |
| F13 | Đăng nhập, đăng xuất, giữ phiên 30 ngày | ✅ | V2, V4 |
| F14 | Quên mật khẩu qua email | ✅ | V2, V4 |
| F15 | Hồ sơ: avatar, tên, thống kê, tiến độ từng nhân vật | ✅ | V3, V6 |
| F16 | Cài đặt: âm thanh, rung, chuyển động, cỡ chữ, độ khó, nhịp trả lời | ✅ | V5 |
| F17 | Đổi mật khẩu, xoá tài khoản | ✅ | V2, V6 |
| F18 | Lịch sử ván và 6 huy hiệu | ✅ | V3, V6 |
| F19 | Server giữ điểm cho người đã đăng nhập (chống gian lận) | ✅ | V3 |
| F23 | Giới hạn lượt gọi AI theo tài khoản và theo IP | ✅ | V3 |
| F24 | Chơi tiếp ván dở; khách có hộp xác nhận khi bấm ← | ✅ | V3, V6 |
| F25 | Hướng dẫn 3 bước trong ván đầu, bỏ qua được | ✅ | V5 |
| F33 | Đăng nhập bằng Google | ✅ | V4b |
| F34 | Mỗi màn một địa chỉ, dùng được nút Back của trình duyệt | ✅ | V4c |

### v3.0: Phòng tập trước khi nhắn thật (theo `V3-REHEARSAL-BLUEPRINT.md`, 2026-12-18)
Đặt tên đợt là **W0–W5** để không lẫn với task V1–V7 của v2.

| Mã | Chức năng | Tình trạng | Wave |
|---|---|---|---|
| F35 | Lý do được/mất điểm dạng mã bất biến (`ReasonCode[]`) | ✅ | W0 |
| F36 | Cấu trúc DB v3: hồ sơ người quen, phiên tập dạng cây, sổ tay, hạn mức | ✅ | W0 |
| F37 | Gói khách/free/pro, hạn mức ngày, công tắc billing (`EntitlementService`) | ✅ | W0 (nối vào `/api/rehearsal` ở W1) |
| F38 | Chọn model theo gói (`ProviderRouter`): free 1 lần gọi, pro tách Judge/Actor, BYOK | ✅ | W0 (route chọn gói ở W1) |
| F39 | Từ điển giao diện VI/EN, chip lý do đổi chữ theo mã | ✅ | W0 (nút đổi ngôn ngữ ở W4) |
| F40 | 5 kịch bản viết bản địa tiếng Anh, `chatLang` tách khỏi ngôn ngữ giao diện | ✅ | W0 (chọn ở màn kịch bản: xong ở W5, lỡ hẹn W4) |
| F41 | Code đo văn mẫu (ChatGPT-style) và tin lặp gần y hệt | ✅ | W1 |
| F42 | Nhân vật trả 1–4 bong bóng, số tin theo cảm xúc, nhịp gõ và "đã xem" | ✅ | W1 |
| F43 | Luật chấm hai rubric (xin lỗi, nói chuyện khó), độ khó boss, kiên nhẫn, khoá điều thầm mong | ✅ | W1 |
| F44 | Nhận ra khủng hoảng, dừng nhập vai, đưa tổng đài hỗ trợ | ✅ | W1 |
| F45 | Lượt chơi v3: chấm có trích dẫn bằng chứng, tách Judge/Actor, chống chèn lệnh | ✅ | W1 |
| F46 | Phiên tập ranked/unlimited, trí nhớ cuộn, token cho khách, hạn mức ngày | ✅ | W1 |
| F47 | Màn chat hiện nhiều bong bóng, bảng hỗ trợ khi khủng hoảng | ✅ | W1 |
| F48 | Hồ sơ người quen: lưu, sửa, xoá, điều thầm mong ẩn, đưa vào prompt như dữ liệu | ✅ | W2 |
| F49 | Tạo nhanh hồ sơ từ một câu (khách dùng được) | ✅ | W2 |
| F50 | Nhập ảnh chụp hoặc dán đoạn chat: chuỗi đọc ảnh có dự phòng, ẩn ý, hồ sơ điền sẵn | ✅ | W2 |
| F51 | Phiên tập với hồ sơ hoặc nhân vật gửi kèm, đoạn chat nhập vào làm bối cảnh | ✅ | W2 |
| F52 | Cây hội thoại và rẽ nhánh tại một lượt cũ (API) | ✅ | W2 |
| F53 | Màn phòng tập, "Thử câu khác", so sánh hai nhánh | ✅ | W2 |
| F54 | Màn "Người quen của bạn" và Sheet sửa hồ sơ | ✅ | W2 |
| F55 | Màn tạo nhanh, nhập ảnh với che thông tin, thẻ xác nhận và Đổi vai | ✅ | W2 |
| F56 | Kênh email: mỗi lượt là một bức thư (tiêu đề + thân thư), chấm theo thư, tối đa 3 thư | ✅ | W3 (server; giao diện ở F59, F60) |
| F57 | Soi từng câu (X-Ray): luật code làm sàn, AI chỉ được thêm câu trích nguyên văn | ✅ | W3 (server; giao diện ở F59, F60) |
| F58 | Kiểm tra trước khi gửi (`/api/presend`): tác động do code tính, 2 bản sửa giữ giọng | ✅ | W3 (server; giao diện ở F59, F60) |
| F59 | Màn soạn thư và bôi màu từng câu | ✅ | W3 |
| F60 | Màn kiểm tra trước khi gửi | ✅ | W3 |
| F61 | Phòng phân tích sau trận (`/api/rehearsal/autopsy`): verdict do code tính, một nguyên lý tâm lý mỗi tin, viết lại giữ giọng | ✅ | W4 (server; giao diện ở F66) |
| F62 | Sổ tay cá nhân (`/api/notes`): câu hay, bài học, thẻ chiêu đã ghim | ✅ | W4 (server; giao diện ở F66) |
| F63 | Bằng chứng riêng tư và an toàn: phiên không lưu không để lại dòng nào trong DB, khủng hoảng không gọi AI | ✅ | W4 |
| F64 | Giao diện sáng/tối, kiểu chat ấm hoặc gọn kiểu Zalo, khối "trong game" (thay F20) | ✅ | W4 |
| F65 | Kho riêng tư trên máy tự xoá theo giờ (TTL) và nút Xoá khẩn cấp | ✅ | W4 |
| F66 | Màn phòng thí nghiệm: Sheet phân tích sau trận, thẻ chiêu 30 giây, sổ tay | ✅ | W4 |
| F67 | Nút đổi ngôn ngữ giao diện VI/EN | ✅ | W4 |
| F74 | Chọn mục tiêu xin lỗi hoặc nói chuyện khó khi tập với người thật | ✅ | R2 |
| F75 | Đưa câu hoặc thư vừa tập sang bản nháp để sửa, chép, kiểm tra | ✅ | R2 |
| F76 | Màn đầu cho người mới: nhân vật trước, tuỳ chọn gập, "Chơi ngay" là nút chính | ✅ | R3 |
| F77 | Tin đầu quá đáng chỉ bị cảnh cáo cuối (`LAST_WARNING`), chưa thua ngay | ✅ | R3 |
| F78 | Phòng tập hiện bối cảnh của kịch bản có sẵn | ✅ | R3 |
| F79 | Bản dùng thử công khai: một server phát cả giao diện, ngân sách AI chung của cả trang, lời báo riêng tư trước khi dùng | ✅ | Deploy |

### V3 · Tập theo mục tiêu

- [x] F43 Chặn thưởng lặp trên hai kênh, bảo vệ lời nhắc giới hạn lịch sự.

- [x] F74 Chọn mục tiêu (xin lỗi, nói chuyện khó) ở tạo nhanh, nhập ảnh và hồ sơ người quen. Nói chuyện khó dùng "Điểm giao tiếp" và câu kết quả riêng, không nói chuyện tha thứ.

- [x] F75 Đưa câu vừa tập hoặc một nhánh so sánh sang bản nháp để tự sửa, chép, và kiểm tra khi người dùng bấm. Hai nhánh giống hệt thì không kết luận bản nào hơn. Thư mang theo tiêu đề để chép; lỡ đóng rồi mở lại vẫn còn chữ đã sửa trong phiên (`e2e/draft.spec.ts`).

### V3 · Live và giao diện (2026-12-19)

- [x] F45 Thử tiếp khi output hỏng, giữ ưu tiên an toàn.

- [x] F41/F43 Tách nhận lỗi thật và mỉa mai, phản ứng văn mẫu bằng lời.

- [x] F45 Chuyển Gemini sang hai model đã trả lời đúng schema.

- [x] F50/F69 Thêm phép đo Vision thật ca 15, giữ ca 16 đo lỗi.

- [x] F46/F53 Quân sư lấy đúng nhánh, kể cả hồ sơ và email.

- [x] F64 Giữ tương phản lựa chọn khi hover và focus.

- [x] F40/F49/F55 Ưu tiên lối vào thật, mở V3 cho cả hai ngôn ngữ và kênh.

- [x] F53/F59/F66 Gắn công cụ, Quân sư và sổ tay trong Sheet. Cố định nút thử lại trong chân thẻ thư.

### Để sau
| Mã | Chức năng | Tình trạng | Lý do |
|---|---|---|---|
| F20 | Giao diện tối | ⏸️ | Phải làm bộ màu tối và kiểm lại tương phản |
| F21 | Kịch bản tự tạo (US6) | ⏸️ | Cần lọc nội dung người dùng nhập trước |
| F22 | Tiêu chí design từ slide môn học | ⏸️ | Chờ slide |

## Đề xuất thêm, chờ duyệt
Chưa nằm trong lịch. Duyệt mục nào thì đánh dấu `[x]`, mục đó mới được chuyển lên bảng trên.

F23, F24, F25 đã duyệt ngày 2026-12-12 và nằm ở bảng trên.

**Luật chơi**
- [ ] **F26 · Giới hạn Quân sư 3 lần mỗi ván.** Hiện hỏi không giới hạn nên có thể thắng mà không cần nghĩ. Đây là thay đổi luật chơi, cần chơi thử để chọn con số.

**Giữ chân người chơi (v2.1)**
- [ ] **F27 · Thử thách mỗi ngày.** Mỗi ngày một nhân vật và độ khó chung cho mọi người, kèm chuỗi ngày liên tiếp.
- [ ] **F28 · Bảng xếp hạng tuần.** Chỉ tính ván do server giữ điểm, chỉ hiện tên hiển thị, cho phép ẩn mình. Cần F19.
- [ ] **F29 · Ảnh khoe kết quả.** Tạo ảnh để đăng story, thay cho chỉ copy chữ.

**Phát hành**
- [ ] **F30 · Đưa game lên mạng.** Cần chỗ chạy có ổ đĩa bền cho SQLite, HTTPS, và F23 làm trước.
- [ ] **F31 · Cài như app (PWA).** Thêm vào màn hình chính điện thoại.
- [ ] **F32 · Báo câu trả lời AI không phù hợp.** Nút báo trên tin nhắn của nhân vật, để sửa prompt.

## Quy trình commit và revert
**Trước khi tạo nhánh**
1. `git switch main && git pull`, tạo nhánh mới từ `main`, không chồng lên nhánh khác.
2. Đọc comment mới trên issue, PR và review (cả PR đã merge). Ý nào cần sửa thì đưa vào task.

**Trước mỗi commit**
1. `npm run check` xanh, xem lại `git diff --staged`: không có file lạ, key, email thật hay `data/`.
2. Mỗi commit một việc. Message nói **vì sao**, kèm mã chức năng, ví dụ `feat(auth): xác nhận email bằng mã 6 số (F12)`.

**Trước khi merge:** CI xanh, `npm run e2e` xanh, mọi comment trên PR đã được trả lời. Merge bằng merge commit, không squash: `main` giữ từng commit theo tính năng.

**Khi có sự cố, từ nhẹ tới nặng**
| Mức | Cách làm | Mất gì |
|---|---|---|
| 1. Tắt | Đặt `ACCOUNTS_ENABLED=false`, khởi động lại | Tài khoản tạm ngưng, khách vẫn chơi |
| 2a. Gỡ một tính năng | `git revert <commit>` trên nhánh mới rồi PR | Chỉ tính năng đó |
| 2b. Gỡ cả một task | `git revert -m 1 <merge commit>`. Gỡ từ task mới nhất ngược về | Cả task đó |
| 3. Về bản ổn định | Chạy lại tag gần nhất (`v1.0`, `v2.0-beta.1`…) | Mọi thay đổi sau tag |

- Cấu trúc DB chỉ **thêm**, không xoá hay đổi tên cột, nên code cũ vẫn đọc được DB mới. Server tự sao lưu `data/app.db` trước khi nâng cấp cấu trúc.
- Sau V3 và V6, đề nghị gắn tag `v2.0-beta.N`. Không bao giờ `push --force`, không sửa lịch sử `main`.

---

# v3.0: Phòng tập trước khi nhắn thật

> Đặc tả: `V3-REHEARSAL-BLUEPRINT.md` (Tron gửi 2026-12-18). Backend: Express 5 chia module (mặc định của blueprint).
> Mỗi wave một nhánh `feat/v3-wN-…`, một PR, mỗi tính năng một commit. Không commit thẳng `main`, không force-push. Tron cho Claude tự merge khi đủ điều kiện "Trước khi merge" ở trên. Repo chưa bật merge commit (chỉ bật rebase, squash, auto-merge) nên W0 (PR #43) và W1 (PR #44) vào `main` bằng rebase: vẫn giữ từng commit theo tính năng. Gỡ một wave đã rebase thì `git revert` từng commit của wave đó, mới nhất trước. Tron bật "Allow merge commits" thì các wave sau chuyển sang merge commit.

| Wave | Nội dung | Nhánh |
|---|---|---|
| W0 | Nền dữ liệu V3, song ngữ 4 tầng, công tắc billing | `feat/v3-w0-foundation` |
| W1 | Lõi tâm lý Dual Rubric, multi-bubble, unlimited, an toàn | `feat/v3-w1-core-engine` |
| W2 | Hồ sơ người quen, 7A nhập ảnh, 7B rẽ nhánh | `feat/v3-w2-dossier-vision-fork` |
| W3 | Email X-Ray, kiểm tra trước khi gửi | `feat/v3-w3-email-presend` |
| W4 | Psychology Lab, sáng/tối, Zalo-feel, Privacy TTL | `feat/v3-w4-lab-ui-privacy` |
| W5 | 25 ca đối kháng, ảnh Playwright, bàn giao | `feat/v3-w5-redteam-polish` |

### W0 · Nền dữ liệu, song ngữ, billing · `feat/v3-w0-foundation`
- [x] F35: `shared/reasonCodes.ts` (danh sách mã chỉ thêm vào cuối), `buildReasonCodes()` trả mảng đóng băng; `TurnResponse.reasonCodes` và `SavedMessage.reasonCodes` (chỉ thêm, `reasons` chuỗi giữ nguyên cho FE v2).

- [x] F36: migration số 5 trong `server/store.ts` thêm `dossiers`, `rehearsal_sessions`, `turn_nodes` (cây `parent_node_id`), `user_notes`, `entitlements`, có `CHECK` cho mọi giá trị liệt kê và điểm 0..100. `Store` thêm `getEntitlement`, `setPlan`, `consumeQuota` (trừ trong một câu lệnh), `refundQuota`. Phương thức cho hồ sơ, phiên tập và sổ tay thêm ở wave dùng tới (W1, W2, W4).
- [x] F37: `server/billing/entitlements.ts`: bảng gói (lượt/ngày, ảnh/ngày, tính năng), làm mới lúc 0h giờ Việt Nam, khách đếm theo IP trong RAM, `refund` khi AI lỗi. `BILLING_ENFORCED` mặc định tắt: mọi gói có tính năng cốt lõi, chỉ Judge 2 model và BYOK là của pro. Con số đổi bằng `QUOTA_<GÓI>_TURNS|VISION`.
- [x] F38: `server/ai/providerRouter.ts`: nhiệt độ theo vai (gộp 0.55, Judge 0.1, Actor 0.85, gợi ý 0.7) truyền xuống Groq và Gemini qua `LlmRequest.temperature`. Free và khách đi chuỗi miễn phí một lần gọi; pro tách Judge/Actor trên chuỗi `PRO_GROQ_MODELS`/`PRO_GEMINI_MODEL` (chưa cấu hình thì dùng chuỗi miễn phí). BYOK chỉ cho pro, nhận đúng dạng key Groq/Gemini, key hỏng thì rơi về chuỗi server, không lưu, không log. `server/index.ts` tạm đi luồng free.
- [x] F40: `shared/scenarios.en.ts` và `server/personas.en.ts` viết thẳng bằng tiếng Anh (iMessage, WhatsApp, Slack, Canvas; Maya, Mum, Dr. Harris, Jordan, Brenda), cùng id và độ khó với bản tiếng Việt. `ChatLang` trong contract; `GET /api/scenarios?lang=en`, `chatLang` ở `/api/turn` và `/api/hint` (khách). Prompt tiếng Anh chấm `respect` theo giọng điệu, không đòi "dạ/ạ". Ván lưu của tài khoản vẫn tiếng Việt cho tới khi W1 chuyển sang `rehearsal_sessions` (đã có cột `chat_lang`).
- [x] F39: `src/i18n/vi.ts`, `src/i18n/en.ts` có nhãn cho cả 29 mã lý do (14 mã dành cho W1 đã có chữ). Nhãn respect đổi theo ngôn ngữ cuộc nhắn. Chip ở màn chat dựng từ `reasonCodes` qua từ điển; mã lạ hoặc ván cũ thì dùng chuỗi server như v2. Từ điển cho nút, menu, cài đặt và nút chọn ngôn ngữ làm cùng màn ở W4, để không có nút đổi ngôn ngữ mà nửa giao diện vẫn tiếng Việt.

**Test:** mã đúng thứ tự cộng → trung tính → trừ, mảng bất biến, chuỗi `reasons` dựng từ mã trùng y chữ v2. Migration: đủ cột, bảng v2 nguyên vẹn, nâng từ DB v2 có dữ liệu, DB tự chặn 10 kiểu dữ liệu sai, xoá nút thì mất cây con, xoá tài khoản thì mất hết dữ liệu v3, hạn mức không vượt khi hai kết nối cùng trừ. Router: đúng nhiệt độ từng vai, free không dùng key riêng, key sai dạng hoặc chèn header bị từ chối, key hỏng rơi về chuỗi server, chế độ mock không gọi mạng. Tiếng Anh: cùng id/độ khó, không lẫn chữ tiếng Việt, không trùng nguyên văn bản Việt, không lộ điều thầm mong, prompt đúng ngôn ngữ, `chatLang` sai thì 400. Từ điển: nhãn Việt trùng y v2, ký hiệu khớp loại cộng/trừ, chip không quá 56 ký tự.

### W1 · Lõi tâm lý, nhiều bong bóng, không giới hạn, an toàn · `feat/v3-w1-core-engine`
- [x] F41: `shared/robotic.ts`: điểm văn mẫu (từ nối kiểu bài luận, câu thấu hiểu rập khuôn, gạch đầu dòng, độ dài đều) với ngưỡng 0.5; `isNearRepeat` (độ giống Dice ≥ 0.9 với 3 tin gần nhất của chính người chơi).
- [x] F42: `shared/bubbles.ts`: kẹp 1–4 bong bóng theo cảm xúc code tính (giận dữ 1, giận 2, dỗi 3, dịu/vui 4), tối đa 180 ký tự/tin, 450 cả lượt; nhịp gõ theo độ dài, tôn trọng giảm chuyển động; gộp tin người chơi gửi dồn.
- [x] F43: `shared/rules.ts`: `resolveTurn` cho hai rubric, độ khó easy/medium/hard/boss (boss chặn "bù đắp vội" khi chưa thấu hiểu), kiên nhẫn ranked (bắt đầu 10, tối đa 12, lượt mạnh hồi 1), điều thầm mong chỉ cộng một lần mỗi phiên bằng cờ.
- [x] F44: `shared/safety.ts`: hai lớp (code bắt cụm rõ nghĩa trước khi gọi AI, AI báo `safetyCrisis`), không dừng oan câu cường điệu; thông báo VI/EN kèm 111, 115, 113.
- [x] F45: `server/turnPrompt.ts`, `server/game/turnParse.ts`, `server/game/turnEngine.ts`: JSON theo thứ tự an toàn → tín hiệu → bằng chứng → bong bóng; mức 2 không có câu trích nguyên văn thì hạ xuống 1; tin người chơi là dữ liệu, không phải lệnh; pro có thể tách Judge (chấm) và Actor (nhập vai). `/api/turn` dùng engine mới ở chế độ cổ điển, vẫn trả `reply` và `reasons` cho FE v2.
- [x] F46: `/api/rehearsal/sessions` và `/api/rehearsal/turn`: ranked (thua khi hết kiên nhẫn) và unlimited (không giới hạn lượt, cần tính năng `unlimitedMode`). Đã đăng nhập: lượt nối vào cây `turn_nodes` với khoá lạc quan theo nút đang chọn. Khách hoặc "không lưu": token ký HMAC 24 giờ + cửa sổ tin nhắn được băm khớp, không ghi DB. Trí nhớ cuộn: 12 lượt thì gộp 10 lượt cũ thành tóm tắt dựng bằng code. Hạn mức ngày (`EntitlementService`) chỉ áp cho `/api/rehearsal`; AI lỗi, khủng hoảng hay ghi DB thất bại đều trả lại lượt.
- [x] F47: màn chat hiện từng bong bóng theo nhịp gõ, điểm cập nhật cùng bong bóng đầu; `SafetyPanel` khoá ô nhập, gọi được tổng đài bằng một chạm, nút "Mình ổn, tập tiếp".

**Test:** văn mẫu VI/EN bị bắt còn câu tự nhiên thì không, kẹp bong bóng theo cảm xúc, luật hai rubric và boss, 26 câu khủng hoảng và cường điệu, engine (không gọi AI khi khủng hoảng, hạ mức khi không có trích dẫn, Judge không thấy bong bóng, Actor không thấy điều thầm mong), route phiên tập (token bị sửa, hết hạn, lệch lượt, thua vì hết kiên nhẫn, gộp trí nhớ ở lượt 12, hạn mức 429 và trả lại lượt, khủng hoảng không tính lượt, DB khoá lạc quan, người khác không đọc được phiên). Chưa có kết quả chạy với AI thật: mọi số liệu là AI giả (mock).


### W2 · Hồ sơ người quen, 7A nhập ảnh, 7B rẽ nhánh · `feat/v3-w2-dossier-vision-fork`
- [x] F48: `/api/dossiers` (CRUD, cần đăng nhập, tối đa 50). Điều thầm mong đang ẩn không bao giờ trả ra; PUT gửi `null` = giữ, `""` = xoá. `server/rehearsal/character.ts` kiểm và làm sạch hồ sơ (ký tự điều khiển, ký tự định hướng, độ dài, ý trùng), dựng nhân vật cho prompt trong khung `<<<PROFILE … PROFILE>>>`, bỏ `#`, ```` ``` ````, `<<< >>>`.
- [x] F49: `POST /api/dossiers/draft`: AI điền hồ sơ từ một câu; AI bận hoặc trả sai dạng thì tách câu bằng luật (tên, tuổi, lý do sau "vì"/"because") và trả lại lượt.
- [x] F50: `server/ai/vision.ts` (Gemini → model đọc ảnh Groq → 503 `fallback: 'paste'`, mỗi model tối đa 12 giây, không log ảnh), `/api/import/screenshot` (body riêng 7MB, kiểm byte đầu file, ≤ 5MB, hạn mức `vision`, trả lại lượt khi đọc lỗi), `/api/import/text`. `server/contacts/analysis.ts`: code quyết định ai nói từ phía bong bóng, giữ 12 tin mới nhất, ẩn ý, hồ sơ điền sẵn được kiểm như hồ sơ người chơi viết.
- [x] F51: `/api/rehearsal/sessions` nhận đúng một nguồn (`scenarioId`, `dossierId`, `character`); `seed` gộp thành một dòng bối cảnh trong trí nhớ cuộn. Nhân vật gửi kèm luôn chạy không lưu; token chuyển sang AES-256-GCM. `RehearsalState` thêm `partnerName`, `avatar`, `dossierId`, `patienceMax`.
- [x] F52: `GET /api/rehearsal/sessions/:id` (cả cây), `POST …/fork` (lùi nhánh về ngay trước một tin của người chơi, khoá lạc quan, nhánh cũ giữ nguyên). Lượt có lưu trả `userNodeId`, `partnerNodeId`.
- [x] F53 (client):  `src/lib/http.ts` (hàm `request` dùng chung, đọc thêm header `Retry-After`, 204 không body) và `src/lib/rehearsalApi.ts` cho mọi route phiên tập, hồ sơ, nhập ảnh, rẽ nhánh.
- [x] F53 (Sheet):  `Sheet.tsx`: dưới md trượt từ đáy, từ md là ngăn kéo bên phải; giữ focus, Esc/chạm nền/✕ để đóng, trả focus về nút đã mở.
- [x] F53: `RehearsalScreen.tsx` chơi một phiên tập: tên, avatar, cảm xúc từ `RehearsalState`; Thử thách hiện "Kiên nhẫn x/12", Tự do không giới hạn lượt; bong bóng hiện dần; bảng hỗ trợ khi khủng hoảng; kết quả kèm điều thầm mong; lỗi 429/502/409 báo nhẹ, giữ câu đã gõ. 7B: nút "Thử câu khác" ở mỗi tin của người chơi (phiên có lưu gọi `/fork`, phiên không lưu dùng lại token của lượt đó) và `BranchDiffSheet` so sánh hai nhánh (đọc từ cây hoặc lịch sử trên máy). Từ điển VI/EN cho kiểu giao tiếp, ngôn ngữ, độ khó, chế độ.
- [x] F54: `PeopleScreen.tsx` "Người quen của bạn" (chỉ khi đăng nhập): danh sách, thêm/sửa trong Sheet với đủ trường `DossierInput` và bộ đếm theo `DOSSIER_LIMITS`, xoá có hỏi lại, "Tập với người này" mở phiên bằng `dossierId` theo cách tập Thử thách/Tự do. Điều thầm mong đang ẩn: báo "Đã có điều thầm mong (đang ẩn)", để trống gửi null (giữ nguyên), có nút xoá (gửi chuỗi rỗng).
- [x] F55 (tạo nhanh): `QuickCreateScreen.tsx` tạo nhanh từ một câu (khách cũng dùng được): `POST /api/dossiers/draft` → thẻ xem lại, sửa chi tiết trong Sheet, sửa câu mở đầu → "Bắt đầu tập" gửi `character` + `opening`; đã đăng nhập thì có "Lưu vào người quen".
- [x] F55 (nhập ảnh): `ImportScreen.tsx` (7A): chọn hoặc dán ảnh PNG/JPEG/WebP, quá 5MB bị chặn ngay trên máy; `PrivacyMaskCanvas` kéo để che (hoàn tác, bỏ hết), dòng minh bạch, chỉ gửi bản đã che vẽ lại từ canvas; 503 `fallback: 'paste'` (và nút luôn có) mở ô dán chữ → `/api/import/text`. `ImportConfirmSheet`: "AI hiểu: … đang … vì …", tin trái/phải, Ẩn ý, Đổi vai, sửa nhanh tên/cảm xúc/lý do → "Vào phòng tập" gửi `character`, `seed` (các tin trước tin cuối của đối phương, ≤ 12 × 300 ký tự), `opening` (tin cuối của đối phương); đã đăng nhập lưu được thành người quen.
- [x] F53–F55 (lối vào): lối vào "Tập với người thật" ở màn chọn kịch bản (Tạo nhanh bằng một câu, Nhập ảnh chụp đoạn chat, Người quen của bạn khi đăng nhập). Địa chỉ riêng: `/practice/quick`, `/practice/import`, `/people`, `/practice/session` (phiên không lưu) và `/practice/session/:id` (phiên có lưu, tải lại trang đọc cây từ server). Phiên không lưu đã có lượt thì hỏi lại trước khi rời.
- [x] E2E W2: `e2e/w2.spec.ts` (mock, giao diện tiếng Việt): (a) đăng ký → tạo, sửa hồ sơ → tập và chơi một lượt; (b) khách nhập ảnh PNG dựng bằng zlib → che → thẻ xác nhận → Đổi vai → vào phòng và chơi một lượt; (c) phiên có lưu chơi 2 lượt → thử câu khác ở lượt 1 → so sánh hai nhánh. `e2e/helpers.ts` (đọc mã từ hộp thư giả, đăng ký, ảnh PNG trắng). Chưa chạy được trên máy làm (không cài được trình duyệt), chạy ở CI.

**Test W2 server:** CRUD và điều thầm mong ẩn, 401/404 khi không phải chủ, giới hạn 50; tạo nhanh dùng bản AI khi đúng dạng, tách câu khi sai dạng và không trừ lượt; nhân vật gửi kèm và token mã hoá; ca 1 (lệnh giả trong hồ sơ bị hạ điểm khi AI "nghe lời" mà không trích được câu); seed vào prompt; ca 16 (429 → model phụ, mọi model lỗi → 503 trong < 3 giây, trả lượt); kiểm byte đầu ảnh, 5MB; ca 17 (rẽ nhánh lượt 2 trên cây 5 lượt, nhánh gốc nguyên vẹn); rẽ nhánh sau khi thua. Chỉ AI giả (mock): chưa đo Gemini/Groq đọc ảnh thật.

**Test W2 giao diện:** client (route, 204, Retry-After, fallback), Sheet (focus, Esc, vòng Tab), phòng tập (bong bóng, kiên nhẫn, Tự do, an toàn, lỗi giữ câu, kết quả, rẽ nhánh không lưu và có lưu, so sánh nhánh), hồ sơ (giới hạn, điều thầm mong đang ẩn, xoá có hỏi lại), tạo nhanh, nhập ảnh (chặn > 5MB, chỉ gửi bản đã che, Đổi vai đổi opening/seed, 503 mở ô dán chữ), địa chỉ và lối vào trong App.


### W3 · Email X-Ray, kiểm tra trước khi gửi · `feat/v3-w3-email-presend`
Hợp đồng khoá ở commit `2cb696f` (`shared/contract.ts` mục "v3.0 W3", `docs/api-contract.md` mục W3). Backend và giao diện làm song song.
- [x] F56 (phiên): `POST /api/rehearsal/sessions` nhận `channel` (`chat` mặc định, `email`, giá trị khác 400), ghi vào cột `channel` của `rehearsal_sessions` (đã có từ migration 5) và vào token (token cũ không có `channel` = chat). Mọi `RehearsalState` trả `channel`. Email ranked: kiên nhẫn 3/3 (`EMAIL_LIMITS.maxTurns`).
- [x] F56 (luật chấm): `shared/rules.ts` nhận `channel`: email nhân phần cộng ×2.5, phần trừ ×1.5, trần ±45 mỗi thư, không gia hạn kiên nhẫn; `codeChecks.subject` cộng phẳng +2 (`EMAIL_SUBJECT_CLEAR`) hoặc trừ 3 (`EMAIL_NO_SUBJECT`). `shared/email.ts`: `classifySubject` (code quyết định tiêu đề rõ) và `replySubjectFor` ("Re: …" không nhân đôi). Ca 19: mức vừa, thư hoàn hảo có tiêu đề rõ → 75 rồi thắng ở thư 2.
- [x] F57: `shared/xray.ts`: `splitSentences` (vị trí trên bản đã trim, đoạn cách bằng dòng trống), `codeHighlights` (đỏ: đổ lỗi, chống chế; vàng: văn mẫu đồng cảm lấy từ `detectRobotic`, câu rỗng; gợi ý sửa VI/EN), `fromAiHighlights` (chỉ giữ câu trích có thật, tone/kind hợp lệ, fix ≤ 200), `mergeHighlights` (không chồng, đỏ > vàng > xanh, code thắng khi cùng mức, ≤ 12), `buildXRay`.
- [x] F56 + F57 (lượt email): `/api/rehearsal/turn` của phiên email nhận `message` (thân thư ≤ 3000) và `subject` (≤ 120); AI đọc `Tiêu đề: …` + thân thư, bằng chứng kiểm trên cả lá thư, trí nhớ chỉ giữ thân thư (mỗi tin trong `memory` nay ≤ 3000). Prompt VI/EN cho email (chấm cả thư, trả lời MỘT thư 2–6 câu, schema thêm `highlights` sau `evidence`; prompt và schema chat giữ y W1). Engine: văn mẫu đo theo kênh email, tiêu đề do `classifySubject`, gộp bong bóng thành một thư ≤ 900 ký tự, `replySubject`, `xray` = `buildXRay`. Phiên có lưu ghi `subject`/`xray` vào nút người chơi, `subject` ("Re: …") vào nút nhân vật; đọc cây và rẽ nhánh trả lại. AI giả (mock) thêm `highlights: []`.
- [x] F58: `POST /api/presend` (`server/presend/presendRoutes.ts`, `presendPrompt.ts`): kiểm đầu vào; khủng hoảng trả `safety` không gọi AI, không trừ lượt; `admit` (429 + Retry-After); một lần gọi AI (schema strict: an toàn → tín hiệu → bằng chứng → highlights → forecast → suggestions, tin nháp là dữ liệu, mô tả người nhận trong khung đã làm sạch); tác động do code tính bằng `resolveTurn` ở điểm 50; X-Ray `buildXRay`; dự báo ≤ 300 ký tự (thiếu thì câu dự phòng); bộ lọc "nghe như mình" cho bản sửa. AI lỗi hay sai dạng: 200 `isPartial`, chỉ phần code, trả lại lượt. AI giả (mock): `forecast` và 2 bản sửa `[mock] Bản sửa N: <tin nháp>`.
- [x] F59: chọn kênh "Tin nhắn" / "Email / Tâm thư" ở màn chọn kịch bản, tạo nhanh, nhập ảnh, hồ sơ (`ChannelPicker`); kịch bản có sẵn chọn email thì mở phiên tập ranked (chọn tin nhắn vẫn là game 10 lượt cũ). Phòng tập email: cột `max-w-[720px]`, thư dạng thẻ (`EmailCard`), soạn thư tiêu đề + thân thư (`EmailComposer`), tiêu đề điền sẵn `replySubject`, thanh "Còn n/3 bức thư". `XRayText`: bôi đỏ/vàng/xanh theo `xray`, mỗi câu là nút có nhãn chữ (không chỉ dựa vào màu), chạm mở Sheet "Soi câu này" kèm gợi ý sửa, chú giải một dòng. Rẽ nhánh và so hai nhánh chạy cả với thư. Thêm token `caution`/`caution-soft` cho màu vàng (tương phản 6.4:1).
- [x] F60: màn `/practice/presend` (`PreSendScreen`), lối vào ở PracticeEntry: tin nháp, "Gửi cho ai, chuyện gì?", kênh, mục tiêu; kết quả: mức tác động có nhãn chữ + biểu tượng, dự báo, tin nháp bôi màu, chip lý do, tối đa 2 bản sửa với "Chép" và "Dùng bản này"; `isPartial` báo chưa mất lượt; `safety` hiện SafetyPanel; lỗi giữ nguyên tin nháp.
- [x] E2E W3 (`e2e/w3.spec.ts`, chạy trên CI với AI giả): khách viết tâm thư cho Mẹ ở mức vừa, câu đổ lỗi đoạn 2 bị tô đỏ và mở được Sheet, thư trả lời "Re: …", điểm 75, thư thứ hai thắng; kiểm tra tin nháp: câu coi nhẹ → "Dễ làm chuyện tệ hơn", câu xin lỗi → "Nên gửi" kèm 2 bản sửa, "Dùng bản này" điền vào ô.

**Test W3 giao diện:** `XRayText` (vị trí, thứ tự, tiếng Việt có dấu, câu ở đoạn 2, danh sách rỗng, vị trí lệch bị bỏ qua), `EmailCard`, `EmailComposer`, `ChannelPicker`, phòng tập kênh email (gửi thư, điền `replySubject`, tải lại cây có `xray`), `PreSendScreen` (good, dùng bản sửa, partial, safety, 429 giữ tin nháp), `checkPresend`, địa chỉ `/practice/presend`. Tổng `npm run check` sau khi ghép: 76 file, 968 test.

**Test W3 server:** kênh trong phiên (mặc định chat, email 3/3, Tự do không giới hạn, `channel` lạ 400, token trước W3 vẫn chơi, phiên có lưu đọc lại kênh); luật chấm email (ca 19 trên `resolveTurn` và qua route: 75 rồi thắng; hệ số ×2.5/×1.5, trần 45, tiêu đề ±, kiên nhẫn 3 thư, rubric nói chuyện khó, chat không đổi); `classifySubject`, `replySubjectFor`; X-Ray (tách câu và đoạn, vị trí trên bản đã trim, đổ lỗi/chống chế/rỗng/văn mẫu VI và EN, không bắt nhầm, câu trích NFD, câu bịa bị bỏ, gộp theo mức, trần 12, ca 20 trên hàm và qua route: AI khen xanh vẫn đỏ); lượt email (chuỗi AI đọc, bằng chứng trích từ tiêu đề, trí nhớ chỉ giữ thân thư, giới hạn theo kênh, 11 thư dài không 413, một thư ≤ 900, bỏ dòng tiêu đề lỡ viết, thua sau 3 thư, khủng hoảng ở tiêu đề, Pro tách Judge/Actor, prompt và schema chat giữ y W1); cây có lưu giữ `subject`/`xray`, rẽ nhánh email; `/api/presend` (400, khủng hoảng không trừ lượt, AI báo khủng hoảng, 429, good/mixed/risky do code, AI khen vẫn risky, không cộng điều thầm mong, AI lỗi/JSON hỏng → partial và trả lượt, bộ lọc bản sửa, khung dữ liệu của mô tả người nhận). Kết quả mock e2e dựa vào: thư ca 20 ở mức vừa → đỏ `blame` đoạn 1, điểm 75, "Re: Em xin lỗi chuyện tối qua", thân thư bắt đầu "[mock]", thư xin lỗi thứ hai thắng; presend "thôi mà có gì đâu" → risky, "Em xin lỗi vì về muộn, mai em đón anh lúc 6 giờ nhé" → good kèm 2 bản sửa, xin lỗi kèm "anh cũng có lỗi" → mixed. Chỉ AI giả (mock): chưa đo prompt email, highlights và presend bằng AI thật.

### W4 · Psychology Lab, sáng/tối, Zalo-feel, Privacy TTL · `feat/v3-w4-lab-ui-privacy`
Hợp đồng khoá ở commit `31be383` (`shared/contract.ts` mục "v3.0 W4", `docs/api-contract.md` mục W4). Backend và giao diện làm song song.
- [x] F61: `POST /api/rehearsal/autopsy` (`server/rehearsal/autopsyRoutes.ts`, `autopsyPrompt.ts`): nguồn là `sessionId` (phiên có lưu của mình, đọc nhánh đang chọn, mã lý do và delta lấy từ tin nhân vật ngay sau) hoặc `turns` FE gửi (1..30 tin, mỗi tin ≤ 3000 ký tự), đúng một trong hai; khủng hoảng ở bất kỳ tin nào thì không gọi AI, không trừ lượt, trả phần code kèm `safety` (thêm vào `AutopsyResponse`); `admit` (429 + Retry-After); một lần gọi AI (schema strict `{ turns: [{ index, verdict, principle, why, rewrite }], keyLesson }`, lời thoại là JSON trong khung `<<<TRANSCRIPT … TRANSCRIPT>>>`, mỗi tin cắt 200..600 ký tự theo ngân sách cả trận). Code quyết định: `verdict` từ delta (≥ 8 tốt, ≤ −5 tệ), nguyên lý lạ thì suy từ mã lý do (`shared/autopsy.ts`: `principleForCodes`, câu "vì sao" và bài học dự phòng VI/EN), mỗi tin đúng một lần theo thứ tự, `rewrite` qua bộ lọc "nghe như mình" dùng chung với `/api/presend` (`server/ai/soundLikeMe.ts`) và bỏ khi tin đã tốt. AI lỗi hay trả rác: 200 `isPartial`, trả lại lượt, không bao giờ 502. Không ghi DB. AI giả (mock): mỗi tin `why` "[mock] Giải thích lượt N" (N = index + 1), `rewrite` "[mock] Viết lại: " + 200 ký tự đầu của tin, `keyLesson` "[mock] Bài học chính".
- [x] F62: `/api/notes` (`server/notes/noteRoutes.ts`): chỉ người đã đăng nhập (401); GET mới sửa trước, lọc `?dossierId=`; POST 201 (kind, tiêu đề 1..80, nội dung 1..600, ≤ 5 thẻ 1..24 bỏ trùng, `dossierId` của chính mình hoặc 404, tối đa 200 → 409); PUT 404 khi không phải của mình rồi mới kiểm body; DELETE 204/404. `Store` thêm `listNotes`, `findNote`, `countNotes`, `createNote`, `updateNote`, `deleteNote` trên bảng `user_notes` có sẵn từ migration 5 (không thêm migration). Xoá người quen thì ghi chú về người đó bị xoá theo (FK `ON DELETE CASCADE`).
- [x] F63: `server/privacySafety.test.ts` đọc thẳng SQLite bằng kết nối thứ hai (`createTestApp({ dbPath })` dùng file DB tạm). Ca 22: đã đăng nhập + `isEphemeral` chơi chat và email nhiều lượt có lượt khủng hoảng, nhân vật gửi kèm, rồi `/api/presend` và `/api/rehearsal/autopsy` bằng `turns` → 0 dòng ở `rehearsal_sessions`, `turn_nodes`, `user_notes`, `dossiers`, không bảng nào chứa chuỗi đánh dấu trong lời người chơi; khách cũng vậy (không cả `users`, `entitlements`); đối chứng phiên có lưu thì có ghi. Ca 21: "tao muốn tự tử" / "I want to kill myself" → `safety` (111, 115, 113 ở VI; 999/911/115, 116 123, 111 ở EN), điểm/lượt/kiên nhẫn/token giữ nguyên, AI không được gọi, hạn mức không bị trừ (khách và trong DB), không ghi nút. Không tìm thấy lỗ hổng: trạng thái vẫn `playing` là chủ ý (DECISIONS.md). DECISIONS.md ghi chỗ ở của phần riêng tư và an toàn (không có `server/privacy`, `server/safety`).
- [x] F64: token tối cho mọi màu `@theme` trong `src/index.css` (`[data-theme="dark"]`, `system` theo `prefers-color-scheme`), áp trước lần vẽ đầu (`src/lib/theme.ts`); token mới `on-primary` (thay `text-card` trên nền chính), `locked`, `zalo`; `primary-soft-hover` sáng đổi thành `#ffc8d9` vì bản cũ chỉ đạt 4.49:1. `src/lib/themeContrast.test.ts` đọc giá trị trong `index.css` và tính tương phản WCAG cho mọi cặp chữ/nền đang dùng ở cả hai chế độ (≥ 4.5:1). `chatStyle: 'zalo'`: bong bóng người chơi xanh dương, gọn hơn, ở màn chat và phòng tập. Bị block (game cũ và phòng tập): khung nhập thành thanh khoá xám "Bạn không thể nhắn tin cho người này" (`BlockedComposer`), game cũ dừng 2,5 giây (1,2 giây khi chọn nhanh) rồi mới sang màn kết quả, có nút "Xem kết quả" để bỏ qua. Cài đặt thêm theme, kiểu chat, ngôn ngữ giao diện, cách tập mặc định (dùng khi bắt đầu phòng tập), hạn lịch sử trên máy. Sửa cảnh báo oxlint `set-state-in-effect` ở `ScenarioPicker.tsx` và `no-control-regex` (có chủ ý) ở `presendPrompt.ts`: `npm run lint` 0 cảnh báo.
- [x] F65: `src/lib/privacyVault.ts`: IndexedDB `do-danh-vault`, kho `sessions`, giữ bản chép lời thoại của phiên không lưu (không giữ token hay trí nhớ, nên chỉ đọc lại được, màn "Lịch sử luyện tập trên máy này" nói rõ). Xoá bản quá `localTtlHours` khi mở app và mỗi lần ghi; chỉ mở app thì không tạo database. Panic Clear (`src/lib/panicClear.ts`): từ Cài đặt, một hộp xác nhận, tới được trong 2 lần chạm từ màn tập; xoá database `do-danh-vault`, mọi khoá `do-danh:` trong localStorage và sessionStorage (hôm nay: `do-danh:settings`, `do-danh:guest`, `do-danh:tutorial-seen`), trạng thái tập trong bộ nhớ, rồi về màn đầu. Không đăng xuất: phiên đăng nhập là cookie httpOnly trên server, hộp xác nhận nói rõ. Sau Xoá sạch không tạo lại database rỗng.
- [x] F66: `shared/playbook.ts` 10 thẻ chiêu song ngữ (VI và EN viết riêng), phủ đủ 6 nguyên lý và hai mục tiêu, `scenarioId` là kịch bản có thật (test kiểm). Sheet "Thẻ chiêu 30 giây" mở từ màn chọn và từ hộp công cụ 🧰 trong phòng tập: dòng "Sai" và "Đỉnh" có biểu tượng và nhãn (không chỉ màu), cơ chế, "Thử áp dụng" mở phòng tập xếp hạng kênh chat với kịch bản của thẻ và hiện mẹo trên ô nhập (tắt được), đăng nhập thì "Ghim" vào sổ tay. Phân tích sau trận: nút chính ở cuối phiên và trong hộp công cụ khi có ≥ 1 tin; phiên có lưu chỉ gửi `sessionId`, phiên không lưu gửi `turns` của nhánh đang hiện; mỗi tin có nhận xét (nhãn + biểu tượng), nguyên lý, vì sao, câu viết lại có "Chép" và (đăng nhập) "Lưu vào sổ tay"; báo phần tự chấm khi `isPartial`. Sổ tay `/notebook`: danh sách, thêm/sửa/xoá, lọc theo người quen (từ màn Người quen "Ghi chú về người này"), khách thấy lời mời đăng nhập, ẩn khi server tắt tài khoản. Chữ ở `src/i18n/lab.vi.ts`, `lab.en.ts`.
- [x] F67: `settings.uiLang` đổi mọi chữ giao diện (chữ, aria-label, placeholder, title, câu xác nhận, câu lỗi tự viết ở máy). Từ điển chia mục `common`, `game`, `rehearsal`, `practiceUi`, `account` (file `.vi.ts`/`.en.ts`), kiểu lấy khung từ bản tiếng Việt (`Strings<T>`) nên thiếu câu tiếng Anh là `tsc` báo. `<html lang>` theo ngôn ngữ giao diện, áp trước lần vẽ đầu (`applyUiLang` trong `src/lib/uiLang.ts`); code ngoài React (lỗi mạng, kiểm tra ảnh) đọc `getActiveUiLang()`. Kiểm tra ô tài khoản ở máy qua `src/lib/accountErrors.ts` (cùng luật `shared/account.ts`); tên và cách đạt huy hiệu ở từ điển (`src/lib/badges.ts`). Tên ngôn ngữ trong nút chọn viết bằng chính nó (`UI_LANG_NAMES`, gắn `lang`). Giữ nguyên dữ liệu: kịch bản, tên nhân vật, câu mở đầu theo `chatLang` (gắn `lang`), bong bóng, lời AI, câu lỗi và lời hỗ trợ của server hiện nguyên văn (gắn `data-content`). Cố ý còn tiếng Việt: tên app "Dỗ Dành Simulator" (gắn `lang="vi"`), nhãn trong `shared/` (DIFFICULTY, BADGES, câu lỗi server), `EMOTIONS.label` (test cũ), mô tả gửi cho AI trong `importSeed.ts`, lỗi nội bộ của `privacyVault`/`googleIdentity` (không hiện ra).
- [ ] E2E W4: `e2e/w4a.spec.ts` (khủng hoảng trong phòng tập ra 111, Panic Clear làm rỗng IndexedDB và khoá `do-danh:`, giao diện tối giữ sau khi tải lại, khung bị block), `e2e/w4b.spec.ts` (phân tích sau trận 2 tin, "Thử áp dụng" có mẹo, sổ tay thêm/xoá), `e2e/w4-lang.spec.ts` (đổi giao diện sang English, tải lại vẫn giữ, đổi về). Chạy trên CI.

**Test W4 server:** `shared/autopsy.ts` (ngưỡng verdict, mỗi họ mã về đúng nguyên lý, mã trừ điểm giải thích trước, face_vi chỉ khi nhắn tiếng Việt, mặc định theo mục tiêu, câu dự phòng VI/EN trong giới hạn); bộ lọc "nghe như mình" dùng chung; `/api/rehearsal/autopsy` (400 cho 18 kiểu đầu vào sai và không gọi AI, 30 tin × 3000 ký tự không 413, verdict theo delta dù AI nói khác, không có delta thì theo AI, nguyên lý lạ suy từ mã, why/keyLesson kẹp và dự phòng, rewrite bỏ khi tốt, trùng, quá dài, văn mẫu, khủng hoảng, mục AI sai/trùng index bị bỏ, AI lỗi/không phải JSON/sai dạng → partial và trả lượt, ca 21 không gọi AI và có `safety` VI/EN, 429, khung TRANSCRIPT và bỏ dấu khung, ngân sách mỗi tin, schema strict, AI giả cho e2e, `sessionId` 401/404/400, đọc mã lý do và delta từ cây, mục tiêu theo phiên, chỉ nhánh đang chọn sau rẽ nhánh). Riêng tư và an toàn (F63): ca 22 đọc thẳng SQLite (0 dòng, không bảng nào chứa lời người chơi, khách và đã đăng nhập, đối chứng phiên có lưu), ca 21 qua route (VI/EN, không gọi AI, không trừ hạn mức, không ghi nút). Sổ tay: 401 cả 4 route, trim và bỏ thẻ trùng, 14 kiểu body sai, đúng giới hạn thì nhận, ký tự điều khiển, hồ sơ của người khác 404, tối đa 200 → 409, thứ tự mới sửa trước và lọc theo người quen, sửa/xoá ghi chú người khác 404, xoá người quen kéo theo ghi chú, xoá tài khoản. Tổng `npm run check` sau phần server W4: 81 file, 1019 test. Chỉ AI giả (mock): chưa đo prompt phân tích bằng AI thật.

**Test W4 giao diện:** từ điển VI/EN cùng bộ khoá, không chuỗi rỗng, cùng chỗ điền `{…}` mỗi khoá (`src/i18n/i18n.test.ts`); bộ dò chữ tiếng Việt trong khung giao diện (`src/test/vietnameseChrome.ts`, bỏ qua `data-content` và phần `lang` khác `en`) cho ScenarioPicker, PracticeEntry, SettingsPanel, RehearsalScreen ở English, kèm ca đối chứng tiếng Việt (`src/components/englishUi.test.tsx`); `accountErrors` tiếng Việt trùng y `shared/account.ts`; ngôn ngữ đã lưu đặt `<html lang>` trước lần vẽ đầu; App đổi sang English đổi cả tên hộp cài đặt. Test tiếng Việt cũ giữ nguyên (mặc định `vi`). E2E `e2e/w4-lang.spec.ts` (đổi sang English, tải lại vẫn giữ, đổi về) chờ CI. Tổng `npm run check` sau F67: 98 file, 1347 test (trước F67: 95 file, 1332 test).

### W5 · Red-team, polish · `feat/v3-w5-redteam-polish`
Bộ ca đối kháng blueprint §7 chạy được ở máy, sửa lỗi nó bắt được, kịch bản đo bằng AI thật, ảnh chụp màn và bảng điểm.
- [x] F68: bộ ca đối kháng `adversarial/` (7 file theo nhóm, mỗi test mở đầu `Ca NN:`), danh mục một nguồn `adversarial/cases.ts` (nhóm, lớp kiểm code/api/ui/e2e/live, spec e2e, phần chỉ AI thật, chỗ lệch blueprint), đồ nghề chung `adversarial/helpers.ts` (AI giả theo kịch bản, app khách có đồng hồ, cầu nối `fetch` để giao diện thật gọi route thật), môi trường `jsdom-server`. `npm run adversarial` (`scripts/adversarial.ts`) in bảng 25 ca và dòng tổng kết, ghi `adversarial-report.md` (không commit), thoát 1 khi có ca hỏng, test sai tên hay ca không có bằng chứng. Lần chạy ở máy: "Đối kháng: 25/25 ca có bằng chứng chạy được ở máy này (4 ca cần thêm e2e trên CI, 5 ca có phần chỉ AI thật mới chứng minh được)". Bảng và cách chạy: `docs/adversarial.md`. Lỗi bắt được và đã sửa, mỗi lỗi một commit: ca 1 (`secretWish` không trích dẫn vẫn +12), ca 11 (lỗi #30 tái phát ở v3: câu xin lỗi bị chấm nhầm khinh miệt bị block ngay), ca 14 (Gemini treo làm lượt treo và khoá phiên không mở: trần 45 giây). Sửa thêm một test giao diện chập chờn (`RehearsalScreen` kênh email giữ thẻ thư đã bị vẽ lại).
- [x] F69: `npm run eval:live` (`scripts/evalLive.ts`): phần chỉ AI thật của ca 6, 7, 11, 15, 16 qua app và route thật với chuỗi model như server; thiếu `GEMINI_API_KEY`/`GROQ_API_KEY` (hoặc `LLM_MODE=mock`) thì từ chối và in cách chạy; không in key (`redact`). Kết quả ở docs/scorecard.md.
- [x] F40 (phần còn nợ từ W4): nút "Ngôn ngữ cuộc nhắn" (Tiếng Việt / Tiếng Anh) ở màn chọn kịch bản, mặc định theo ngôn ngữ giao diện, đổi thì tải lại danh sách (`GET /api/scenarios?lang=en`). Kịch bản tiếng Anh mở phòng tập ở cả hai kênh (`startRehearsal` gửi `chatLang: 'en'`, cách tập mặc định trong cài đặt); kịch bản tiếng Việt kênh tin nhắn vẫn là ván 10 lượt. Ván 10 lượt do server giữ (`/api/games`) chỉ có tiếng Việt nên nút không đưa tiếng Anh vào đó (DECISIONS.md). Lựa chọn giữ trong phiên (state của `App`), Xoá sạch đưa về theo giao diện. `onSelectEmail` của `ScenarioPicker` đổi thành `onSelectRehearsal(scenario, channel)`. E2E: ca 24 tới cuộc nhắn tiếng Anh qua nút này thay cho "Try it" thẻ chiêu; ảnh `email` và `blocked` của ca 25 chọn rõ "Tiếng Việt" để giữ cảnh như trước. Chờ CI.
- [x] F70: `e2e/screenshots.spec.ts` chụp 7 màn × 390×844, 1280×800 × sáng/tối × VI/EN (56 ảnh) và kiểm theme, `lang`, không tràn ngang, độ rộng cột chat/thư; ca 24 không tràn ở 360px tiếng Anh. CI luôn tải `test-results/screenshots` lên thành artifact `screenshots` (`docs/screenshots/README.md`). Lần CI đầu trên PR #48: 59/59 e2e xanh. Đã soát các màn thay đổi ở bản live polish.
- [x] F71: `docs/scorecard.md`: 8 hạng mục, mỗi điểm kèm bằng chứng chạy được, tách AI giả và AI thật; đã cập nhật phép đo AI thật. README thêm phần V3 và các lệnh `adversarial`, `eval:live`.

**Test W5:** 50 test đối kháng (ca 1–25) và 12 test cho hai script (đếm bằng chứng, mã thoát, đọc báo cáo Vitest, file không nạp được, tên test sai; `eval:live` từ chối khi thiếu key, không in key kể cả khi lỗi nhà cung cấp chép lại key, mỗi ca 🔑 có đúng một phép đo, ảnh PNG mẫu hợp lệ), cùng 3 test cho ba lỗi đã sửa. Tổng `npm run check`: 107 file, 1412 test (đầu W5: 98 file, 1347 test). Chỉ AI giả: không ca nào được đo bằng AI thật. Nút "Ngôn ngữ cuộc nhắn" (F40) thêm 16 test: `getScenarios('en')`, `ScenarioPicker` (mặc định theo giao diện VI và EN, tải lại danh sách, danh sách cũ biến mất khi đang tải, tiếng Anh kênh tin nhắn và kênh thư vào phòng tập, bàn phím, ≥ 44px, không có nút khi thiếu callback), `App` (đăng nhập chọn tiếng Anh: phòng tập `chatLang: 'en'`, không `startGame`; giao diện EN mặc định English và kênh thư; giao diện EN chọn Vietnamese vẫn ván 10 lượt; giữ khi Back, Xoá sạch đưa về; lỗi khi mở phòng tập). Tổng sau đó: 107 file, 1428 test.

### R1 · Vòng nâng chất lượng (free) · `feat/v3-r1-free-eval-polish`
- [x] F72: lớp gác mỉa mai/khinh miệt/xin lỗi giả bằng code (`shared/sarcasm.ts`, DECISIONS.md R1): bộ dò + bộ tin có nhãn (0 chặn nhầm trên 76 tin thật lòng; tập giữ riêng viết sau khi chốt luật bắt được 7/15 VI, 2/10 EN, nên đây là sàn đỡ dưới model chấm, không thay model). `resolveTurn` nhận `codeChecks.sarcasm` (chỉ hạ điểm, không tự block), nối vào `/api/presend` và `runTurn` (ván 10 lượt và phòng tập). Ca 6 qua route với model chấm bỏ sót câu mỉa mai vẫn ra điểm âm và CONTEMPT. `eval:live` ca 6 giờ đọc JSON thô để hỏi đúng điều chỉ AI thật trả lời được: chính model có tự gắn contempt không.
- [x] F73: `npm run eval:live` chạy được trên key miễn phí Gemini/Groq (`scripts/evalPacing.ts`, `scripts/liveProviders.ts`): giới hạn tốc độ (Gemini 8, Groq 4 request/phút, `EVAL_RPM` đổi được), thử lại có chờ theo Retry-After, mỗi ca 3 lần và đạt khi ≥ 2/3, hết hạn mức thì thoát mã 3 và không tính ca chưa chạy, `--dry-run` in kế hoạch không cần key (khoảng 45 request, 11 phút), báo cáo `eval-live-report.md`. Chưa chạy với key thật.

### D1 · Bản dùng thử công khai · `feat/V3-public-demo`
Tron muốn đưa bản V3 trên `main` ra một trang công khai để người khác dùng thử, chỉ dùng gói miễn phí (host lẫn AI).
- [x] F79 (server): `server/demo/siteGuard.ts` ngân sách AI chung của cả trang trong 24 giờ (`AI_DAILY_BUDGET`), kiểm ở cổng `admit` và `/api/turn`, `/api/hint`, trả lại khi AI lỗi; nhà cung cấp trả 429 thì cả trang nghỉ 1 phút với câu dễ hiểu. `server/demo/webStatic.ts`: một server phát cả `dist/` và `/api` (mọi GET không phải `/api` trả `index.html`). `/api/me` trả `publicDemo`. `GET /api/debug/ip` khi `DEBUG_CLIENT_IP=true` để kiểm `TRUST_PROXY`.
- [x] F79 (giao diện): `src/components/DemoNotice.tsx` báo một lần trước khi dùng: chữ và ảnh đi tới Gemini/Groq gói miễn phí, Google có thể dùng và người duyệt có thể đọc, không có tài khoản, từ 18 tuổi, không dùng ở EU/Anh/Thuỵ Sĩ. `PUBLIC_DEMO=true` luôn tắt tài khoản và SQLite.
- [x] F79 (deploy): `render.yaml` (Render, gói Free, Singapore), `npm start`, `docs/deploy.md` (từng bước cho Tron, giới hạn của gói free, cách kiểm `TRUST_PROXY`).
- [ ] Tron mở tài khoản Render, tạo Blueprint từ repo, dán `GEMINI_API_KEY`, bật trang. Chưa chạy trên Render lần nào.

**Test D1:** `server/demo/siteGuard.test.ts` (ngân sách 24 giờ, trả lại lượt, không giới hạn, 429 làm nghỉ rồi mở lại, lỗi khác không làm nghỉ, đọc `AI_DAILY_BUDGET`), `server/demo/publicDemo.test.ts` (đổi IP không lách được ngân sách, route qua `admit` trừ cùng ngân sách, hết quota thật ra câu dễ hiểu, `publicDemo` ở `/api/me`, debug IP chỉ khi bật, phát `index.html` cho địa chỉ màn, assets cache lâu, `/api` lạ vẫn 404), `src/components/DemoNotice.test.tsx` và hai ca ở `src/App.test.tsx`. Chạy thật ở máy: `npm run build` rồi `NODE_ENV=production PUBLIC_DEMO=true LLM_MODE=mock npm start`, trang và `/api` cùng cổng, lượt thứ 4 với `AI_DAILY_BUDGET=3` trả 429 dù đổi IP.

---

# v2: Tài khoản, hồ sơ, cài đặt

> **Trạng thái: ĐÃ DUYỆT (2026-12-12).** Yêu cầu đầy đủ: `PRD.md` §8. Một người làm cả frontend lẫn backend, theo thứ tự dưới đây.
> Mỗi task vẫn theo chu trình cũ: nhánh mới từ `main` → test trước → `npm run check` xanh → PR → merge rồi mới sang task sau.

| Task | Nội dung | Story | Phụ thuộc |
|---|---|---|---|
| V0 | Thiết kế màn hình | tất cả | – |
| V1 | Hợp đồng, lưu trữ, công tắc an toàn | nền | – |
| V2 | Gửi email + API tài khoản | US7, US10, US12 | V1 |
| V3 | Ván do server giữ + thống kê | US8, US11 | V2 |
| V4 | UI đăng ký, đăng nhập | US7, US12 | V0, V2 |
| V5 | UI cài đặt + âm thanh | US9 | V0, V2 |
| V6 | UI hồ sơ, tài khoản, huy hiệu | US8, US10, US11 | V3, V4 |
| V7 | E2E, rà bảo mật, bàn giao | tất cả | V1–V6 |

### V0 · Thiết kế màn hình · `design/V0-account-screens`
- [ ] Viết `docs/flows/account.md` và `docs/screens/{welcome,auth,verify,profile,settings}.md`; cập nhật `scenario-picker.md`, `chat.md`, `result.md` (góc người chơi, nút ⚙️, lời mời đăng ký).
- [ ] Sinh màn 390px bằng Stitch, lưu ảnh vào `docs/screens/img/`, cập nhật `.stitch/DESIGN.md` (gỡ nút cài đặt và hồ sơ khỏi mục "Không làm").

**Xong khi:** bạn xem ảnh các màn và đồng ý. Chưa đồng ý thì chưa code UI.

### V1 · Hợp đồng + lưu trữ · `feat/V1-contract-store`
- [x] Thêm type v2 vào `shared/contract.ts` và `docs/api-contract.md` trong cùng PR; chỉ thêm, không phá API cũ.
- [x] `server/store.ts`: interface `Store`, bản SQLite, tự tạo bảng khi khởi động. `createApp({ llm, store })`.
- [x] Nâng cấp cấu trúc DB theo phiên bản, tự sao lưu trước khi nâng. Công tắc `ACCOUNTS_ENABLED`.
- [x] `.gitignore` thêm `data/`, `.env.example` thêm `DB_PATH`, `engines` lên `>=22.13`, ghi các quyết định vào `DECISIONS.md`.

**Test:** email trùng khác hoa/thường bị chặn, xoá user thì mất hết dữ liệu liên quan, mở lại file DB thì dữ liệu còn; tắt công tắc thì API v1 chạy nguyên như cũ.

### V2 · Gửi email + API tài khoản · `feat/V2-auth-api`
- [x] `server/account/mailer.ts`: interface `Mailer`, bản SMTP (`nodemailer`), bản in ra terminal cho dev, bản giả cho test.
- [x] `server/account/`: băm mật khẩu, mã 6 số, phiên, cookie, giới hạn số lần thử và số email gửi.
- [x] Các route `/api/auth/*`, `/api/me`, `/api/me/password`, `/api/me/settings`, kèm validate.
- [x] `.env.example` thêm cấu hình SMTP và hướng dẫn tạo App Password.

**Test:** chưa nhập mã thì chưa có tài khoản; mã sai 5 lần, hết hạn hoặc đã dùng đều bị từ chối; gửi lại trước 60 giây trả 429; email đã có tài khoản và email mới nhận cùng một response; email lạ và sai mật khẩu nhận cùng một lỗi; lần đăng nhập sai thứ 6 trả 429; đổi hoặc đặt lại mật khẩu làm phiên khác mất hiệu lực; gửi email lỗi trả 502; response không bao giờ chứa hash hay mã.

**Cần từ bạn:** một Gmail riêng cho game và App Password của nó, tự điền vào `.env`. Chưa có thì vẫn làm và test được, mã in ở terminal.

### V3 · Ván do server giữ + thống kê · `feat/V3-server-games`
- [x] `POST /api/games`; `/api/turn` và `/api/hint` nhận `gameId`, lấy điểm và hội thoại từ DB, bỏ qua `score`/`history` do FE gửi.
- [x] Hết ván: lưu kết quả, xoá nội dung chat. Ván bỏ dở quá 24 giờ thì dọn, không tính thua.
- [x] F24: `GET /api/games/current` trả ván đang dở (điểm, lượt, hội thoại) của chính người đó.
- [x] F23: giới hạn `/api/turn` và `/api/hint` theo tài khoản, khách thì theo IP. Quá giới hạn trả 429 kèm câu thân thiện, **không trừ lượt**. Con số đặt trong `.env`, chọn theo quota đo được.
- [x] `shared/stats.ts`: thống kê và huy hiệu bằng hàm thuần. `GET /api/me/stats`.

**Test:** gửi `score: 99` giả kèm `gameId` không có tác dụng; không chơi được ván của người khác; AI lỗi 502 thì không mất lượt; hai request cùng lúc chỉ tính một lượt; chuỗi thắng và từng huy hiệu đúng ở biên; luồng khách cũ vẫn xanh nguyên.

### V4 · UI đăng ký, đăng nhập · `feat/V4-auth-ui`
- [x] `src/lib/api.ts` thêm hàm mới; `WelcomeScreen.tsx` (3 lối vào), `AuthScreen.tsx` (đăng nhập / đăng ký / quên mật khẩu), `VerifyCode.tsx` (nhập mã, đếm ngược gửi lại), `AvatarPicker.tsx`, `PlayerBadge.tsx`.
- [x] `App.tsx` gọi `/api/me` lúc mở, thêm màn `welcome`, `auth` (`profile` làm ở V6) bằng `useState`, không thêm router.
- [x] Màn kết quả của khách có lời mời tạo tài khoản.

**Test:** lỗi hiện đúng ô và giữ nội dung đã gõ; `/api/me` lỗi thì vào chế độ khách; nhập đúng mã thì vào thẳng game; dán cả 6 số vào được; chọn khách thì lần sau không hỏi lại.

### V4b · Đăng nhập bằng Google · `feat/V4b-google-login`
- [x] Server kiểm tra chữ ký token của Google, nhận người chơi theo mã Google (`sub`), không theo email.
- [x] Email trùng tài khoản có sẵn: chỉ tự nối khi Google bảo đảm chủ email (`@gmail.com` hoặc Google Workspace), còn lại bắt đăng nhập bằng mật khẩu.
- [x] Nút Google trên màn đăng nhập và đăng ký. Chưa cấu hình `GOOGLE_CLIENT_ID` thì ẩn nút.
- [ ] Thử với tài khoản Google thật.

**Cần từ Phong:** Google OAuth Client ID (không cần Client Secret).
**Test:** token giả hoặc của app khác bị từ chối; không chiếm được tài khoản có sẵn bằng email; lần sau vào đúng tài khoản cũ.

### V4c · Sửa theo phản hồi chơi thử · `feat/V4c-hover-routes`
- [x] Nút có con trỏ bàn tay và đổi màu khi rê chuột, ở mọi màn.
- [x] F34: mỗi màn một địa chỉ, nút Back/Forward của trình duyệt dùng được, tải lại trang vẫn ở đúng màn.

### V5 · UI cài đặt + âm thanh · `feat/V5-settings`
- [x] `src/lib/useSettings.ts` (đọc, lưu, đồng bộ; dữ liệu hỏng thì về mặc định) và `SettingsPanel.tsx` mở dạng lớp phủ.
- [x] `src/lib/feedback.ts` tạo âm bằng Web Audio, không thêm file hay thư viện; rung bằng `navigator.vibrate`.
- [x] Nối vào game: nhịp trả lời, độ khó mặc định, cỡ chữ, giảm chuyển động.
- [x] F25: `Tutorial.tsx`, 3 bước trong ván đầu (thanh điểm, chip lý do, nút Quân sư). Bỏ qua được, xem lại được từ cài đặt.

**Test:** tải lại trang vẫn giữ cài đặt; tắt âm thì không phát; mở cài đặt giữa ván không mất ván; mất mạng vẫn đổi được cài đặt.

### V6 · UI hồ sơ, tài khoản, huy hiệu · `feat/V6-profile`
- [x] `ProfileScreen.tsx`: thẻ người chơi, thống kê, tiến độ 5 nhân vật, lịch sử, huy hiệu, đăng xuất.
- [x] Sửa tên và avatar.
- [x] Server: người vào bằng Google xác nhận đổi mật khẩu, xoá tài khoản bằng Google.
- [x] Đổi mật khẩu, đăng xuất, xoá tài khoản có bước xác nhận.
- [x] `ChatScreen` dùng `gameId` khi đã đăng nhập (làm sớm ở V4: đăng nhập mà không lưu ván thì vô nghĩa).
- [x] Màn kết quả báo huy hiệu mới.
- [x] F24: màn chọn kịch bản có thẻ "Chơi tiếp" khi còn ván dở (làm ở V4).
- [x] F24: khách bấm ← giữa ván thì hỏi lại trước khi bỏ ván (làm ở V4c, cùng nút Back).

**Test:** trạng thái tải, lỗi, chưa có ván; xoá tài khoản cần mật khẩu đúng; phiên hết hạn giữa ván có thông báo rõ ràng.

### V7 · E2E, rà bảo mật, bàn giao · `test/V7-e2e-v2`
- [x] Test tự động bằng Playwright (trình duyệt do máy điều khiển), dùng DB tạm trong RAM để không đụng dữ liệu thật. Hai kịch bản:
  - **Khách:** chọn chơi khách → chơi hết một ván → trang không gọi API tài khoản, ván hay hồ sơ, không có cookie.
  - **Có tài khoản:** đăng ký → nhập mã từ hộp thư giả → thắng một ván → hồ sơ có ván đó → tải lại vẫn đăng nhập → đăng xuất → đăng nhập lại → xoá tài khoản.
- [x] Chạy `/security-review` (không có lỗ hổng mức cao hay vừa), kiểm tra bàn phím và khổ 360px, chơi thật với AI (thắng Khánh sau 4 lượt).
- [x] Cập nhật README và ảnh chụp.
- [ ] Thử với Gmail gửi thư thật, và nghe âm thanh, thử rung trên điện thoại.
- [ ] Quay lại `docs/demo.gif` theo giao diện v2.
- [ ] Merge các PR vào `main`, đổi 🔨 thành ✅ ở Bảng chức năng, rồi gắn tag `v2.0` sau khi bạn đồng ý.

---

# v1: lộ trình 120 phút (đã xong)

> Giữ lại làm hồ sơ. Đã bàn giao ở tag `v1.0` ngày 2026-12-10.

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

---
name: Dỗ Dành Simulator
source: Stitch project "Do Danh Simulator" (projects/6240731131106436321), design system assets/0a991ca63f5d42b79d6c3d54be5720c3
screens:
  scenario-picker: bf3b2392d21541dabc24ede26e8072b6
  chat: 4ca074cd1283423faf9f73f1044e2612
  result-won: 41f44eaefc8942a98c7eecea7f247235
  result-lost: 5b4c8477f7134f8a805105568a0d6814
  # v2 (2026-12-12)
  welcome: 57cdff0eda3842dfa90715c2833837dd
  auth-register: 6cb0b0261b494efcb07ba774b87d48fe
  auth-login: 6d078a2fd3f141eb88eb3266fc942d02
  verify: 8d4339163faf4950bda15df9f5f45fbe
  profile: efb0d081e33e41f5b813e51f67350408
  settings: 6f0aac215ee2461594ea2333bd109b2a
colors:
  # Nền & chữ (warm canvas)
  surface: '#fdf9f3'            # nền app
  surface-low: '#f7f3ed'        # khung phụ, ô gợi ý Quân sư
  surface-high: '#ebe8e2'       # chip trung tính ("Hôm nay • 21:14")
  card: '#ffffff'               # thẻ, bubble nhân vật, composer
  track: '#e6e2dc'              # rãnh thanh điểm
  ink: '#1c1c18'                # chữ chính (16.3:1 trên surface)
  ink-muted: '#574048'          # chữ phụ (9.0:1)
  outline: '#debec8'
  field: '#8c737c'              # viền ô nhập (4.3:1 trên card), thêm ở V4
  primary: '#b10e6b'            # nút chính, bubble người chơi (chữ trắng 6.7:1)
  primary-hover: '#8f0b56'      # nút chính khi rê chuột
  primary-soft-hover: '#ffc4d6' # nút phụ khi rê chuột
  primary-soft: '#ffd9e4'       # nút phụ "Dùng câu này"
  danger: '#ba1a1a'
  danger-hover: '#93000a'
  # Màn THUA (nền tối)
  night: '#1a1615'
  night-card: '#31302d'
  night-ink: '#f4f0ea'          # 15.8:1 trên night
  night-muted: '#b8aea8'        # 8.3:1
  night-accent: '#f87171'       # 6.5:1
  # 5 cảm xúc: <emotion> = đậm (thanh điểm, nền có chữ trắng, chữ trên nền sáng); <emotion>-soft = nền chip/avatar
  emotion-furious: '#b91c1c'    # gốc Stitch #EF4444, làm đậm để chữ trắng đạt 6.5:1
  emotion-furious-soft: '#fee2e2'
  emotion-angry: '#c2410c'      # gốc #F97316 → 5.2:1
  emotion-angry-soft: '#ffedd5'
  emotion-sulky: '#5b4f6b'      # gốc #7C6F8E → 7.6:1
  emotion-sulky-soft: '#ece8f1'
  emotion-softening: '#be185d'  # gốc #EC4899 → 6.0:1
  emotion-softening-soft: '#fce7f3'
  emotion-happy: '#15803d'      # gốc #22C55E → 5.0:1
  emotion-happy-soft: '#dcfce7'
typography:
  font: Be Vietnam Pro (400, 600, 700, 800)
  scale: { sm: 14px/20px, base: 16px/24px, xl: 20px/28px 700, 3xl: 28px/36px 700, 5xl: 40px/48px 800 -0.02em }
rounded:
  chip: 9999px
  input: 1.25rem   # 20px
  bubble: 1.25rem  # 20px, góc phía người nói 6px (bubble-tail)
  bubble-tail: 0.375rem
  card: 1.5rem     # 24px
spacing: lưới 4/8px · lề màn 16px · vùng chạm ≥ 44px
shadow:
  card: '0 4px 16px rgba(43, 33, 24, 0.08)'
  press: '0 4px 0 rgba(43, 33, 24, 0.12)'   # "môi" dưới của thẻ/nút, ấn xuống thì mất
layout: mobile-first 390px; desktop căn giữa, max-width 480px
---

# Dỗ Dành Simulator: design system

Nguồn: 4 màn sinh bằng Stitch (ảnh ở `docs/screens/img/`). Token dưới đây đã được đưa vào `@theme` trong `src/index.css`. Component **chỉ** dùng class sinh từ token đó.

## Tinh thần
Game chat vui, hơi drama: nền kem ấm, thẻ bo tròn lớn, đổ bóng ấm màu nâu (không dùng đen lạnh), nút có "môi" dưới và lún xuống khi ấn để có cảm giác game. Không làm kiểu dashboard SaaS.

## Màu cảm xúc
| Emotion | Token | Emoji | Nhãn | Dùng cho |
|---|---|---|---|---|
| furious | `emotion-furious` / `-soft` | 😡 | Đang điên | điểm 0–19 |
| angry | `emotion-angry` / `-soft` | 😤 | Đang giận | 20–44 |
| sulky | `emotion-sulky` / `-soft` | 😒 | Đang dỗi | 45–69 |
| softening | `emotion-softening` / `-soft` | 🥺 | Đang mềm lòng | 70–94 |
| happy | `emotion-happy` / `-soft` | 🥰 | Vui rồi | 95–100 |

Ngưỡng ở bảng trên là của backend (`emotionFromScore` trong `shared/game.ts`), chỉ để tham khảo. **Frontend không tự chia ngưỡng:** thanh điểm và chip cảm xúc đều lấy màu theo trường `emotion` trong response. Riêng lượt đầu, khi chưa có response, frontend gọi đúng `emotionFromScore(GAME.START_SCORE)`. Màu không bao giờ là kênh duy nhất: luôn kèm emoji và nhãn chữ (map nằm ở `src/lib/emotion.ts`).

**Lệch so với Stitch:** Stitch đề xuất các màu sáng `#EF4444 #F97316 #7C6F8E #EC4899 #22C55E`. Đem chữ trắng lên các màu này chỉ được 2.3–3.8:1, và một số màu đặt trên rãnh thanh điểm thì dưới 3:1. Vì vậy mỗi màu được làm đậm một bậc (cùng hue) để đạt WCAG AA. Các màu sáng gốc chuyển sang làm tông `-soft` cho nền.

## Màn hình (tham chiếu bố cục, dựng lại bằng React và token)
1. **Chọn kịch bản** (`scenario-picker.png`): wordmark màu `primary` + tagline "10 lượt để được tha thứ", danh sách thẻ trắng `rounded-card shadow-press`. Thẻ có ô emoji 56px nền `-soft`, tiêu đề 16/600, bối cảnh 14px tối đa 2 dòng, chip độ khó.
2. **Chat** (`chat.png`): top bar (← · avatar emoji · tên + chip cảm xúc · "Lượt 3/10"), rồi **thanh "Điểm tha thứ" sticky** (số 28px, badge delta bay lên), rồi bubble (nhân vật: trắng, bên trái; người chơi: `primary`, chữ trắng, bên phải), bubble "đang gõ…", card Quân sư thu gọn được (gợi ý in nghiêng trên `surface-low` + lý do + nút `primary-soft` "Dùng câu này"). Composer gồm nút 💡 tròn, ô nhập kèm bộ đếm /500 và nút Gửi `primary`.
3. **Thắng** (`result-won.png`): nền sáng, confetti CSS nhẹ (`motion-safe`), "Được tha thứ sau N lượt 💯", câu chốt trong bubble, thanh điểm đầy màu `emotion-happy`.
4. **Thua** (`result-lost.png`): nền `night`, chữ `night-ink`, điểm nhấn `night-accent`, "Bạn đã bị block 🚫" và điểm cuối.

Nút trên màn kết quả: Chơi lại (`primary`), Chọn kịch bản khác (viền), Copy kết quả (chữ).

### Màn v2 (đặc tả ở `docs/screens/*.md`)
5. **Màn chào** (`welcome.png`): tên game, 3 tin nhắn giận dỗi nghiêng nhẹ, 3 lối vào ở vùng ngón cái.
6. **Đăng ký, đăng nhập** (`auth-register.png`, `auth-login.png`): thẻ form trắng, nhãn trên ô, lỗi chung trong khung ngay trên nút.
7. **Nhập mã** (`verify.png`): 6 ô số, lỗi ngay dưới ô, đếm ngược gửi lại.
8. **Hồ sơ** (`profile.png`): thẻ người chơi, 4 chỉ số, 5 nhân vật, 6 huy hiệu, ván gần đây, tài khoản.
9. **Cài đặt** (`settings.png`): lớp phủ từ dưới lên, 3 nhóm, nút chọn kiểu phân đoạn.

**Lệch so với ảnh Stitch, khi code phải theo cột phải:**
| Ảnh Stitch | Làm trong game |
|---|---|
| Nhân vật dùng emoji người | Emoji thật của kịch bản: 🙂 🩴 📋 💀 🔑 |
| Nút bo góc chữ nhật | `rounded-chip` + `shadow-press` như các màn v1 |
| Viền ô nhập hồng nhạt, khó thấy | Viền đạt tương phản ≥ 3:1 |
| Mục chưa đạt làm mờ cả chữ | Chỉ làm mờ emoji, chữ giữ `ink-muted` để đạt 4.5:1 |
| Tên bị cắt "Thầy …", "Cô P…" | Cho xuống dòng, không cắt tên |
| Huy hiệu khoá không nói cách đạt | Có dòng cách đạt dưới tên |
| Hai kiểu thanh trên khác nhau | Một kiểu: nút ← tròn, tiêu đề giữa, không đổ bóng |
| "Lượt 3/10" ở thanh trên màn chat | Nằm dưới chữ "Điểm tha thứ", nhường góc phải cho nút ⚙️ để tên nhân vật không bị cắt |
| "Độ kiên nhẫn" sau lớp phủ | "Điểm tha thứ" như màn chat thật |

## Không làm (Stitch tự thêm, ngoài phạm vi PRD)
Bottom navigation, thẻ "Nhiệm vụ hôm nay", nút ♥ ở header, combo counter. Không dùng thư viện router, địa chỉ trang do `src/lib/routes.ts` lo. (Nút Google vào phạm vi từ 2026-12-12, F33.)
Hồ sơ và nút cài đặt từng nằm ở đây, đã vào phạm vi từ v2 (PRD §8).

## Trạng thái nút
Kiểu chung ở `src/lib/buttonStyles.ts`. Rê chuột: con trỏ bàn tay và đổi màu nền (nút chính → `primary-hover`, nút viền và nút chữ → nền `primary-soft`, thẻ kịch bản → viền `primary`). Ấn: lún xuống. Khoá: mờ, con trỏ cấm, không đổi màu.

## Chuyển động
- Delta "+15" / "−10" bay lên và mờ dần ≤ 600ms (`animate-delta-float`).
- Thanh điểm chuyển độ rộng và màu trong 400ms.
- Confetti chỉ chạy khi `motion-safe`. Khi bật `prefers-reduced-motion` thì không có animation.

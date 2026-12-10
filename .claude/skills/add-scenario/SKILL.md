---
name: add-scenario
description: Thêm một kịch bản dỗ dành mới (nhân vật đang giận) vào Dỗ Dành Simulator, kèm kiểm tra chất lượng persona. Dùng khi người dùng muốn thêm, sửa hoặc cân bằng độ khó của một kịch bản.
---

# Thêm kịch bản

1. Thêm một object vào `SCENARIOS` trong `shared/scenarios.ts`, theo đúng kiểu `Scenario`:
   - `id` dạng kebab-case và duy nhất.
   - `persona` nêu rõ: tính cách, **điều làm nhân vật nguôi giận**, **điều làm nhân vật giận thêm**. Prompt chấm điểm dựa vào đúng 2 ý này nên phải cụ thể.
   - `situation` ≤ 2 câu; `opening` là một câu nói đúng giọng nhân vật.
   - Không dùng tên người thật, không nội dung phân biệt đối xử hay 18+.
2. `npm test`: test `/api/scenarios` kiểm tra id duy nhất và có ít nhất 3 kịch bản.
3. Chơi thử với key thật (`npm run dev`), mỗi kịch bản 2 ván:
   - Ván "dỗ tốt" (nhận lỗi cụ thể, có hành động bù đắp) phải thắng trong 4–8 lượt.
   - Ván "dỗ tệ" (đổ lỗi, "thôi mà") phải thua.
   - Lệch quá xa thì chỉnh `persona`, không chỉnh luật trong `shared/game.ts`.
4. Commit: `feat(scenario): <id>`.
